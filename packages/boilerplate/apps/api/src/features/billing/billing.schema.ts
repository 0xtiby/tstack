import { Schema } from 'effect';

export class BillingUnavailable extends Schema.TaggedError<BillingUnavailable>()(
  'BillingUnavailable',
  { message: Schema.String },
) {}
export class InvalidBillingRequest extends Schema.TaggedError<InvalidBillingRequest>()(
  'InvalidBillingRequest',
  { message: Schema.String },
) {}
export class EntitlementRequired extends Schema.TaggedError<EntitlementRequired>()(
  'EntitlementRequired',
  { message: Schema.String },
) {}
export const Price = Schema.Struct({
  revisionId: Schema.String,
  interval: Schema.Literals(['month', 'year']),
  amount: Schema.Int,
  currency: Schema.String,
  formattedAmount: Schema.String,
  entitlements: Schema.Array(Schema.String),
  purchasable: Schema.Boolean,
});
export const PublicCatalog = Schema.Struct({
  example: Schema.Boolean,
  offers: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      title: Schema.String,
      description: Schema.String,
      features: Schema.Array(Schema.String),
      prices: Schema.Array(Price),
    }),
  ),
});
export const Subscription = Schema.Struct({
  id: Schema.String,
  offerId: Schema.NullOr(Schema.String),
  revisionId: Schema.NullOr(Schema.String),
  status: Schema.String,
  amount: Schema.Int,
  currency: Schema.String,
  formattedAmount: Schema.String,
  interval: Schema.String,
  currentPeriodEnd: Schema.String,
  cancelAtPeriodEnd: Schema.Boolean,
  access: Schema.Boolean,
  entitlements: Schema.Array(Schema.String),
});
export const BillingState = Schema.Struct({
  subscriptions: Schema.Array(Subscription),
  entitlements: Schema.Array(Schema.String),
});
export const DeletionCheck = Schema.Struct({
  allowed: Schema.Boolean,
  forfeitsRemainingAccess: Schema.Boolean,
});
export const BillingLink = Schema.Struct({ url: Schema.String });
export const OrderPage = Schema.Struct({
  page: Schema.Int,
  maxPage: Schema.Int,
  items: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      createdAt: Schema.String,
      status: Schema.String,
      amount: Schema.Int,
      currency: Schema.String,
      formattedAmount: Schema.String,
    }),
  ),
});
