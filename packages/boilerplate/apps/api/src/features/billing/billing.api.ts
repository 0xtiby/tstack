import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from 'effect/http-api';
import { Forbidden, Unauthorized } from '../account/account.schema.js';
import { StorageUnavailable } from '../../lib/http-errors.js';
import {
  BillingLink,
  BillingState,
  BillingUnavailable,
  DeletionCheck,
  EntitlementRequired,
  InvalidBillingRequest,
  OrderPage,
  PublicCatalog,
} from './billing.schema.js';

const errors = [
  Unauthorized.pipe(HttpApiSchema.status(401)),
  StorageUnavailable.pipe(HttpApiSchema.status(503)),
  BillingUnavailable.pipe(HttpApiSchema.status(503)),
];
const writeErrors = [
  ...errors,
  Forbidden.pipe(HttpApiSchema.status(403)),
  InvalidBillingRequest.pipe(HttpApiSchema.status(400)),
];
export class BillingApi extends HttpApiGroup.make('billing', {
  topLevel: true,
}).add(
  HttpApiEndpoint.get('billingCatalog', '/billing/catalog', {
    success: PublicCatalog,
  }),
  HttpApiEndpoint.get('billingState', '/billing/subscriptions', {
    success: BillingState,
    error: errors,
  }),
  HttpApiEndpoint.get('billingDeletionCheck', '/billing/deletion-check', {
    success: DeletionCheck,
    error: errors,
  }),
  HttpApiEndpoint.post('billingCheckout', '/billing/checkout', {
    payload: Schema.Struct({ revisionId: Schema.String }),
    success: BillingLink,
    error: writeErrors,
  }),
  HttpApiEndpoint.post('billingPortal', '/billing/portal', {
    success: BillingLink,
    error: writeErrors,
  }),
  HttpApiEndpoint.get('billingOrders', '/billing/orders', {
    query: Schema.Struct({
      page: Schema.optional(
        Schema.NumberFromString.check(
          Schema.isInt(),
          Schema.isBetween({ minimum: 1, maximum: 10000 }),
        ),
      ),
    }),
    success: OrderPage,
    error: errors,
  }),
  HttpApiEndpoint.get(
    'billingEntitlement',
    '/billing/entitlements/:entitlement',
    {
      params: Schema.Struct({ entitlement: Schema.String }),
      success: Schema.Struct({ granted: Schema.Literal(true) }),
      error: [...errors, EntitlementRequired.pipe(HttpApiSchema.status(403))],
    },
  ),
) {}
