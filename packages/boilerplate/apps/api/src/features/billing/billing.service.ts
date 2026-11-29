import { Clock, Effect, Schema } from 'effect';
import { SqlClient } from 'effect/sql';
import type { models } from '@polar-sh/sdk/2026-10';
import { formatPrice, terms } from '@tstack/billing';
import { BillingProvider } from './billing-provider.js';
import {
  BillingUnavailable,
  EntitlementRequired,
  Subscription,
} from './billing.schema.js';

const Snapshot = Schema.Struct({
  ...Subscription.fields,
  formattedAmount: Schema.optional(Schema.String),
  currentPeriodStart: Schema.String,
  endedAt: Schema.NullOr(Schema.String),
});
type Snapshot = typeof Snapshot.Type;

export function subscriptionView(
  snapshot: Omit<Snapshot, 'access'>,
  now: number,
) {
  const access =
    snapshot.status === 'active' &&
    snapshot.revisionId !== null &&
    snapshot.endedAt === null &&
    Date.parse(snapshot.currentPeriodStart) <= now &&
    now < Date.parse(snapshot.currentPeriodEnd);
  return {
    ...snapshot,
    formattedAmount: formatPrice(snapshot.amount, snapshot.currency),
    access,
    entitlements: access ? snapshot.entitlements : [],
  };
}

export const billingService = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const provider = yield* BillingProvider;
  const { catalog } = provider;
  const deletionCheck = Effect.fn('billingDeletionCheck')(
    function* (userId: string) {
      const known = yield* sql<{
        environment: string;
        id: string;
        customer_id: string;
      }>`SELECT environment, id, customer_id FROM billing_subscriptions WHERE user_id = ${userId}`;
      if (known.some((row) => row.environment !== provider.environment))
        return yield* Effect.fail(
          new Error('Commercial references require another environment'),
        );
      const client = provider.client;
      if (!client) {
        // The untouched starter has no provider to query. Once billing has
        // been configured, missing credentials are uncertainty, not consent.
        if (
          catalog.example &&
          Object.keys(provider.bindings.revisions).length === 0 &&
          known.length === 0
        )
          return { allowed: true, forfeitsRemainingAccess: false };
        return yield* Effect.fail(new Error('Provider verification required'));
      }
      const subscriptions = new Map<string, models.Subscription>();
      let page = 1;
      let maxPage: number;
      do {
        const result = yield* Effect.tryPromise(() =>
          client.subscriptions.list({
            external_customer_id: userId,
            page,
            limit: 100,
          }),
        );
        maxPage = result.pagination.max_page;
        if (!Number.isInteger(maxPage) || maxPage < 0)
          return yield* Effect.fail(
            new Error('Incomplete provider pagination'),
          );
        for (const subscription of result.items) {
          if (subscription.customer.external_id !== userId)
            return yield* Effect.fail(
              new Error('Unexpected subscription owner'),
            );
          subscriptions.set(subscription.id, subscription);
        }
        page++;
      } while (page <= maxPage);
      // A removed/changed external customer association must not hide a known
      // contract. Read missing references individually; 404s also fail closed.
      for (const row of known) {
        if (subscriptions.has(row.id)) continue;
        const subscription = yield* Effect.tryPromise(() =>
          client.subscriptions.get(row.id),
        );
        if (
          subscription.id !== row.id ||
          subscription.customer_id !== row.customer_id
        )
          return yield* Effect.fail(
            new Error('Unexpected subscription reference'),
          );
        subscriptions.set(subscription.id, subscription);
      }
      const now = yield* Clock.currentTimeMillis;
      let allowed = true;
      let forfeitsRemainingAccess = false;
      for (const subscription of subscriptions.values()) {
        // Polar documents these four statuses as ended. Paused, past_due and
        // incomplete can still resume/renew; lack of current rights is not cancellation.
        if (
          ['canceled', 'unpaid', 'incomplete_expired', 'trial_ended'].includes(
            subscription.status,
          )
        )
          continue;
        if (
          !['active', 'trialing', 'past_due', 'paused', 'incomplete'].includes(
            subscription.status,
          )
        )
          return yield* Effect.fail(new Error('Unknown subscription status'));
        if (subscription.cancel_at_period_end !== true) allowed = false;
        if (
          ['active', 'trialing'].includes(subscription.status) &&
          subscription.ended_at === null
        ) {
          const end = Date.parse(subscription.current_period_end);
          if (!Number.isFinite(end))
            return yield* Effect.fail(new Error('Invalid subscription period'));
          if (now < end) forfeitsRemainingAccess = true;
        }
      }
      return {
        allowed,
        forfeitsRemainingAccess: allowed && forfeitsRemainingAccess,
      };
    },
    Effect.mapError(
      () =>
        new BillingUnavailable({
          message:
            'Unable to verify subscriptions. Account deletion is unavailable; please retry.',
        }),
    ),
  );
  const billingState = Effect.fn('billingState')(
    function* (userId: string) {
      const rows = yield* sql<{
        snapshot: string;
      }>`SELECT snapshot FROM billing_subscriptions WHERE environment = ${provider.environment} AND user_id = ${userId} ORDER BY id`;
      const now = yield* Clock.currentTimeMillis;
      const subscriptions = rows.map((row) =>
        subscriptionView(
          Schema.decodeUnknownSync(Snapshot)(JSON.parse(row.snapshot)),
          now,
        ),
      );
      return {
        subscriptions,
        entitlements: [
          ...new Set(
            subscriptions.flatMap((subscription) => subscription.entitlements),
          ),
        ],
      };
    },
    Effect.mapError(
      () =>
        new BillingUnavailable({
          message: 'Subscription state is unavailable',
        }),
    ),
  );

  const requireEntitlement = Effect.fn('requireEntitlement')(function* (
    userId: string,
    entitlement: string,
  ) {
    const state = yield* billingState(userId);
    if (!state.entitlements.includes(entitlement))
      return yield* new EntitlementRequired({
        message: 'This operation requires an active plan entitlement',
      });
  });

  // Webhooks trigger reconciliation with Polar, rather than applying an event's
  // possibly stale body. The SQL compare-and-swap also prevents concurrent reads
  // from writing an older snapshot after a newer delivery has completed.
  const reconcileSubscription = Effect.fn('reconcileSubscription')(function* (
    subscription: models.Subscription,
  ) {
    const userId = subscription.customer.external_id;
    if (!userId) return;
    const modifiedAt = subscription.modified_at ?? subscription.created_at;
    if (!Number.isFinite(Date.parse(modifiedAt)))
      return yield* Effect.fail(new Error('Invalid provider timestamp'));
    const match = Object.entries(provider.bindings.revisions).find(
      ([, binding]) =>
        binding.productId === subscription.product_id &&
        subscription.prices.length === 1 &&
        subscription.prices[0]?.id === binding.priceId,
    );
    const revision = match
      ? catalog.revisions.find((item) => item.id === match[0])
      : undefined;
    const recognized =
      revision &&
      match?.[1].terms === terms(revision) &&
      subscription.amount === revision.amount &&
      subscription.currency === revision.currency &&
      subscription.recurring_interval === revision.interval &&
      subscription.recurring_interval_count === 1;
    const snapshot: Snapshot = {
      id: subscription.id,
      offerId: recognized ? revision.offerId : null,
      revisionId: recognized ? revision.id : null,
      status: subscription.status,
      amount: subscription.amount,
      currency: subscription.currency,
      interval: subscription.recurring_interval,
      currentPeriodStart: subscription.current_period_start,
      currentPeriodEnd: subscription.current_period_end,
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      endedAt: subscription.ended_at,
      entitlements: recognized ? [...revision.entitlements] : [],
      access: false,
    };
    yield* sql`INSERT INTO billing_subscriptions (environment, id, user_id, customer_id, modified_at, snapshot)
    VALUES (${provider.environment}, ${subscription.id}, ${userId}, ${subscription.customer_id}, ${new Date(modifiedAt).toISOString()}, ${JSON.stringify(snapshot)})
    ON CONFLICT(environment, id) DO UPDATE SET
      snapshot = CASE
        WHEN billing_subscriptions.modified_at = excluded.modified_at AND billing_subscriptions.snapshot <> excluded.snapshot
        THEN json_set(excluded.snapshot, '$.status', 'ambiguous', '$.revisionId', NULL, '$.entitlements', json('[]'))
        ELSE excluded.snapshot END,
      modified_at = excluded.modified_at
    WHERE billing_subscriptions.user_id = excluded.user_id AND billing_subscriptions.customer_id = excluded.customer_id
      AND billing_subscriptions.modified_at <= excluded.modified_at`;
  });
  return {
    billingState,
    requireEntitlement,
    reconcileSubscription,
    deletionCheck,
  };
});
