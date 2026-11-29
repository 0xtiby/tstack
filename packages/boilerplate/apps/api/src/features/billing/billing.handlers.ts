import { ByteSize, Effect, Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';
import { webhooks } from '@polar-sh/sdk/2026-10';
import { formatPrice, publicCatalog } from '@tstack/billing';
import { Api } from '../../contract.js';
import { accountAccess } from '../account/current-user.js';
import { BillingProvider } from './billing-provider.js';
import { billingService } from './billing.service.js';
import { BillingUnavailable, InvalidBillingRequest } from './billing.schema.js';

const unavailable = () =>
  new BillingUnavailable({
    message: 'Billing is unavailable. Please try again later.',
  });
export const BillingHandlers = HttpApiBuilder.group(
  Api,
  'billing',
  Effect.fnUntraced(function* (handlers) {
    const provider = yield* BillingProvider;
    const { catalog } = provider;
    const { currentUser, checkOrigin } = yield* accountAccess;
    const { billingState, requireEntitlement, deletionCheck } =
      yield* billingService;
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
          const revision = catalog.revisions.find(
            (item) => item.id === payload.revisionId && item.available,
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
        }),
      )
      .handle('billingPortal', () =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          yield* checkOrigin;
          const client = provider.client;
          if (!client) return yield* unavailable();
          const session = yield* Effect.tryPromise({
            try: () =>
              client.customerSessions.create({
                external_customer_id: user.id,
                return_url: `${provider.webOrigin}/account`,
              }),
            catch: unavailable,
          });
          return { url: session.customer_portal_url };
        }),
      )
      .handle('billingOrders', ({ query }) =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          const client = provider.client;
          if (!client) return yield* unavailable();
          const page = query.page ?? 1;
          const orders = yield* Effect.tryPromise({
            try: () =>
              client.orders.list({
                external_customer_id: user.id,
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
