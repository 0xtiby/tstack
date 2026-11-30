import { Clock, Effect, Schema } from 'effect';
import { SqlClient } from 'effect/sql';
import type { models } from '@polar-sh/sdk/2026-10';
import { formatPrice, terms } from '@tstack/billing';
import { BillingProvider } from './billing-provider.js';
import {
  BillingUnavailable,
  EntitlementRequired,
  InvalidBillingRequest,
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
  const unavailable = () =>
    new BillingUnavailable({
      message: 'Billing is unavailable. Please try again later.',
    });
  const createCheckout = Effect.fn('createCheckout')(function* (
    user: { id: string; email: string; name: string },
    revisionId: string,
  ) {
    const revision = catalog.revisions.find(
      (item) => item.id === revisionId && item.available,
    );
    const binding = revision && provider.bindings.revisions[revision.id];
    if (!revision || !binding || catalog.example)
      return yield* new InvalidBillingRequest({
        message: 'This offer is not available for purchase',
      });
    const client = provider.client;
    if (!client) return yield* unavailable();
    // Never accept price, entitlement, customer identity or redirect inputs.
    // Verify the provider has not been edited outside the versioned catalog.
    const product = yield* Effect.tryPromise({
      try: () => client.products.get(binding.productId),
      catch: unavailable,
    });
    const price = product.prices[0];
    if (
      product.is_archived ||
      product.prices.length !== 1 ||
      !price ||
      price.id !== binding.priceId ||
      price.amount_type !== 'fixed' ||
      price.price_amount !== revision.amount ||
      price.price_currency !== revision.currency ||
      product.recurring_interval !== revision.interval ||
      product.recurring_interval_count !== 1
    )
      return yield* unavailable();
    const checkout = yield* Effect.tryPromise({
      try: () =>
        client.checkouts.create({
          products: [binding.productId],
          external_customer_id: user.id,
          customer_email: user.email || undefined,
          customer_name: user.name,
          allow_discount_codes: false,
          allow_trial: false,
          success_url: `${provider.webOrigin}/account`,
          return_url: `${provider.webOrigin}/account`,
        }),
      catch: unavailable,
    });
    return { url: checkout.url };
  });

  const createPortal = Effect.fn('createPortal')(function* (userId: string) {
    const client = provider.client;
    if (!client) return yield* unavailable();
    const session = yield* Effect.tryPromise({
      try: () =>
        client.customerSessions.create({
          external_customer_id: userId,
          return_url: `${provider.webOrigin}/account`,
        }),
      catch: unavailable,
    });
    return { url: session.customer_portal_url };
  });

  const listOrders = Effect.fn('listOrders')(function* (
    userId: string,
    page = 1,
  ) {
    const client = provider.client;
    if (!client) return yield* unavailable();
    const orders = yield* Effect.tryPromise({
      try: () =>
        client.orders.list({
          external_customer_id: userId,
          page,
          limit: 10,
          sorting: ['-created_at'],
        }),
      catch: unavailable,
    });
    return {
      page,
      maxPage: orders.pagination.max_page,
      items: orders.items.map((order) => ({
        id: order.id,
        createdAt: order.created_at,
        status: order.status,
        amount: order.total_amount,
        currency: order.currency,
        formattedAmount: formatPrice(order.total_amount, order.currency),
      })),
    };
  });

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
    createCheckout,
    createPortal,
    listOrders,
  };
});
