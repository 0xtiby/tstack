import { Schema } from 'effect';
import definition from '../catalog.json' with { type: 'json' };
import sandbox from '../bindings.sandbox.json' with { type: 'json' };
import production from '../bindings.production.json' with { type: 'json' };

const Id = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]*$/));
const Revision = Schema.Struct({
  id: Id,
  offerId: Id,
  interval: Schema.Literals(['month', 'year']),
  amount: Schema.Int.check(Schema.isGreaterThan(0)),
  currency: Schema.String.check(Schema.isPattern(/^[a-z]{3}$/)),
  entitlements: Schema.Array(Id),
  available: Schema.Boolean,
});
const Catalog = Schema.Struct({
  example: Schema.Boolean,
  offers: Schema.Array(
    Schema.Struct({
      id: Id,
      title: Schema.NonEmptyString,
      description: Schema.String,
      features: Schema.Array(Schema.String),
    }),
  ),
  revisions: Schema.Array(Revision),
});
export type Catalog = typeof Catalog.Type;
export type Revision = typeof Revision.Type;
export type Environment = 'sandbox' | 'production';
const Bindings = Schema.Struct({
  environment: Schema.Literals(['sandbox', 'production']),
  revisions: Schema.Record(
    Schema.String,
    Schema.Struct({
      productId: Schema.NonEmptyString,
      priceId: Schema.NonEmptyString,
      terms: Schema.String,
    }),
  ),
});
export type Bindings = typeof Bindings.Type;

export function validateCatalog(input: unknown): Catalog {
  const catalog = Schema.decodeUnknownSync(Catalog)(input, {
    onExcessProperty: 'error',
  });
  const ids = new Set(catalog.offers.map((offer) => offer.id));
  if (ids.size !== catalog.offers.length || !ids.size)
    throw new Error('Unique offers required');
  const revisionIds = new Set<string>();
  const choices = new Set<string>();
  for (const revision of catalog.revisions) {
    if (
      !Intl.supportedValuesOf('currency').includes(
        revision.currency.toUpperCase(),
      )
    )
      throw new Error('Use a supported ISO currency');
    if (!ids.has(revision.offerId) || revisionIds.has(revision.id))
      throw new Error('Invalid offer/revision identity');
    revisionIds.add(revision.id);
    if (new Set(revision.entitlements).size !== revision.entitlements.length)
      throw new Error('Duplicate entitlements');
    const choice = `${revision.offerId}:${revision.interval}`;
    if (revision.available && choices.has(choice))
      throw new Error('Only one current price per offer/interval');
    if (revision.available) choices.add(choice);
  }
  return catalog;
}

export const terms = (revision: Revision) =>
  JSON.stringify({
    id: revision.id,
    offerId: revision.offerId,
    interval: revision.interval,
    amount: revision.amount,
    currency: revision.currency,
    entitlements: revision.entitlements,
  });

export function syncPlan(catalog: Catalog, bindings: Bindings) {
  const productIds = new Set<string>();
  const priceIds = new Set<string>();
  for (const [id, binding] of Object.entries(bindings.revisions)) {
    const revision = catalog.revisions.find((item) => item.id === id);
    if (!revision) throw new Error(`Keep historical revision ${id}`);
    if (binding.terms !== terms(revision))
      throw new Error(
        `Commercial revision ${id} is immutable; add a new revision`,
      );
    if (productIds.has(binding.productId) || priceIds.has(binding.priceId))
      throw new Error('Provider references must be unique');
    productIds.add(binding.productId);
    priceIds.add(binding.priceId);
  }
  return catalog.revisions
    .filter(
      (revision) => revision.available && !bindings.revisions[revision.id],
    )
    .map((revision) => ({
      revisionId: revision.id,
      action: 'create-product' as const,
      amount: revision.amount,
      currency: revision.currency,
      interval: revision.interval,
    }));
}

export const catalog = validateCatalog(definition);
export function formatPrice(amount: number, currency: string) {
  const formatter = new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
  });
  return formatter.format(
    amount / 10 ** formatter.resolvedOptions().maximumFractionDigits!,
  );
}
export function getBindings(environment: Environment): Bindings {
  const bindings = Schema.decodeUnknownSync(Bindings)(
    environment === 'sandbox' ? sandbox : production,
  );
  if (bindings.environment !== environment)
    throw new Error('Bindings belong to a different Polar environment');
  syncPlan(catalog, bindings);
  return bindings;
}

export function publicCatalog(catalog: Catalog, bindings: Bindings) {
  syncPlan(catalog, bindings);
  return {
    example: catalog.example,
    offers: catalog.offers.map((offer) => ({
      ...offer,
      prices: catalog.revisions
        .filter(
          (revision) => revision.available && revision.offerId === offer.id,
        )
        .map((revision) => ({
          revisionId: revision.id,
          interval: revision.interval,
          amount: revision.amount,
          currency: revision.currency,
          formattedAmount: formatPrice(revision.amount, revision.currency),
          entitlements: revision.entitlements,
          purchasable: !catalog.example && !!bindings.revisions[revision.id],
        })),
    })),
  };
}
