import { Clock, Effect } from 'effect';
import { SqlClient } from 'effect/sql';
import type { models } from '@polar-sh/sdk/2026-10';
import { BillingProvider } from './billing-provider.js';
import { BillingUnavailable } from './billing.schema.js';

// Public lifecycle policy shared by auth deletion and the advisory HTTP endpoint.
// Capture services at composition time; native auth callbacks have no Effect context.
export const accountDeletionPolicy = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const provider = yield* BillingProvider;
  const { catalog } = provider;
  return Effect.fn('billingDeletionCheck')(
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
        // Only the untouched starter can delete without provider verification.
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
      // Changed external associations must not hide previously known contracts.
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
        // Paused, past_due and incomplete may resume; no rights is not cancellation.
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
});
