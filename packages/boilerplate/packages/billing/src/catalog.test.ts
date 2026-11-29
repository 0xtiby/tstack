import { expect, it } from 'vitest';
import { validateCatalog, syncPlan, formatPrice } from './catalog.js';

const revision = {
  id: 'pro-month-v1',
  offerId: 'pro',
  interval: 'month',
  amount: 1700,
  currency: 'eur',
  entitlements: ['export'],
  available: true,
};
const input = {
  example: false,
  offers: [
    { id: 'pro', title: 'Pro', description: 'Pro plan', features: ['Exports'] },
  ],
  revisions: [revision],
};

it('preserves historical commercial revisions when new prices go on sale', () => {
  const old = validateCatalog(input);
  const bindings = {
    environment: 'sandbox' as const,
    revisions: {
      'pro-month-v1': {
        productId: 'old-product',
        priceId: 'old-price',
        terms: JSON.stringify({ ...revision, available: undefined }),
      },
    },
  };
  const next = validateCatalog({
    ...input,
    revisions: [
      { ...revision, available: false },
      { ...revision, id: 'pro-month-v2', amount: 2300 },
    ],
  });
  expect(syncPlan(next, bindings)).toEqual([
    {
      revisionId: 'pro-month-v2',
      action: 'create-product',
      amount: 2300,
      currency: 'eur',
      interval: 'month',
    },
  ]);
  expect(() =>
    syncPlan(
      validateCatalog({ ...input, revisions: [{ ...revision, amount: 2300 }] }),
      bindings,
    ),
  ).toThrow(/immutable/);
  expect(() =>
    syncPlan(
      validateCatalog({
        ...input,
        revisions: [{ ...revision, id: 'pro-month-v2' }],
      }),
      bindings,
    ),
  ).toThrow(/historical/);
  expect(old.revisions[0]?.entitlements).toEqual(['export']);
});

it('formats currencies in their own smallest unit and rejects non-recurring choices', () => {
  expect(formatPrice(1700, 'eur')).toBe('€17.00');
  expect(formatPrice(1700, 'jpy')).toBe('¥1,700');
  expect(() =>
    validateCatalog({
      ...input,
      revisions: [{ ...revision, interval: 'lifetime' }],
    }),
  ).toThrow();
  expect(() =>
    validateCatalog({
      ...input,
      revisions: [revision, { ...revision, id: 'another-month' }],
    }),
  ).toThrow(/one current price/);
});
