import { ByteSize, Effect, Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';
import { webhooks } from '@polar-sh/sdk/2026-10';
import { publicCatalog } from '@tstack/billing';
import { Api } from '../../contract.js';
import { authenticatedAccess } from '../../lib/auth-access.js';
import { BillingProvider } from './billing-provider.js';
import { billingService } from './billing.service.js';
import { accountDeletionPolicy } from './billing.lifecycle.js';

export const BillingHandlers = HttpApiBuilder.group(
  Api,
  'billing',
  Effect.fnUntraced(function* (handlers) {
    const provider = yield* BillingProvider;
    const { catalog } = provider;
    const { currentUser, checkOrigin } = yield* authenticatedAccess;
    const deletionCheck = yield* accountDeletionPolicy;
    const {
      billingState,
      requireEntitlement,
      createCheckout,
      createPortal,
      listOrders,
    } = yield* billingService;
    return handlers
      .handle('billingCatalog', () =>
        Effect.succeed(publicCatalog(catalog, provider.bindings)),
      )
      .handle('billingState', () =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          return yield* billingState(user.id);
        }),
      )
      .handle('billingDeletionCheck', () =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          return yield* deletionCheck(user.id);
        }),
      )
      .handle('billingEntitlement', ({ params }) =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          yield* requireEntitlement(user.id, params.entitlement);
          return { granted: true as const };
        }),
      )
      .handle('billingCheckout', ({ payload }) =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          yield* checkOrigin;
          return yield* createCheckout(user, payload.revisionId);
        }),
      )
      .handle('billingPortal', () =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          yield* checkOrigin;
          return yield* createPortal(user.id);
        }),
      )
      .handle('billingOrders', ({ query }) =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          return yield* listOrders(user.id, query.page ?? 1);
        }),
      );
  }),
);

export const BillingWebhooks = Layer.unwrap(
  Effect.gen(function* () {
    const provider = yield* BillingProvider;
    const { reconcileSubscription } = yield* billingService;
    return HttpRouter.add(
      'POST',
      '/billing/webhooks',
      Effect.gen(function* () {
        if (!provider.client || !provider.webhookSecret)
          return HttpServerResponse.empty({ status: 503 });
        const request = yield* HttpServerRequest.HttpServerRequest;
        const body = yield* request.text.pipe(
          Effect.provideService(
            HttpServerRequest.MaxBodySize,
            ByteSize.mebibytes(1),
          ),
        );
        const result = yield* Effect.tryPromise({
          try: () =>
            webhooks.validateEvent(
              body,
              { ...request.headers },
              provider.webhookSecret,
            ),
          catch: (error) => error,
        }).pipe(Effect.result);
        if (result._tag === 'Failure')
          return HttpServerResponse.empty({
            status:
              result.failure instanceof webhooks.PolarWebhookUnknownTypeError
                ? 204
                : 403,
          });
        const event = result.success;
        if (event.type.startsWith('subscription.')) {
          // All supported subscription events have a subscription-shaped data.id.
          const subscription = yield* Effect.tryPromise(() =>
            provider.client!.subscriptions.get(event.data.id),
          );
          yield* reconcileSubscription(subscription);
        }
        return HttpServerResponse.empty({ status: 204 });
      }).pipe(
        Effect.catchCause(() =>
          Effect.succeed(HttpServerResponse.empty({ status: 503 })),
        ),
      ),
    );
  }),
);
