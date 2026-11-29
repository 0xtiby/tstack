import { createPolar } from '@polar-sh/sdk/2026-10';
import { catalog, terms } from '@tstack/billing';

// Deliberately synthetic, never a configured Polar organization or token.
const revisions = catalog.revisions.map((revision) => ({ ...revision }));
revisions.push({
  ...revisions[0]!,
  id: 'example-pro-month-v2',
  amount: 2900,
  entitlements: ['workspace'],
});
revisions[0]!.available = false;
export const billingFixture = {
  environment: 'sandbox' as const,
  catalog: { ...catalog, example: false, revisions },
  bindings: {
    environment: 'sandbox' as const,
    revisions: Object.fromEntries(
      revisions.map((revision, index) => [
        revision.id,
        {
          productId: `fixture-product-${index}`,
          priceId: `fixture-price-${index}`,
          terms: terms(revision),
        },
      ]),
    ),
  },
  client: createPolar({
    environment: 'sandbox',
    accessToken: 'offline-fixture',
    timeout: 2,
  }),
  webhookSecret: 'offline-fixture-webhook-secret',
  webOrigin: 'http://localhost:3000',
};
