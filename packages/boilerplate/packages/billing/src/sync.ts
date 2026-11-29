import { readFile, rename, writeFile } from 'node:fs/promises';
import { createPolar, type models } from '@polar-sh/sdk/2026-10';
import {
  catalog,
  getBindings,
  syncPlan,
  terms,
  type Environment,
} from './catalog.js';

const args = process.argv.slice(2);
const environment = args[0];
if (
  (environment !== 'sandbox' && environment !== 'production') ||
  args.some((arg, index) => index > 0 && arg !== '--apply')
)
  throw new Error('Usage: pnpm preview sandbox|production [--apply]');
const bindings = getBindings(environment);
const plan = syncPlan(catalog, bindings);
console.log(
  JSON.stringify(
    {
      environment,
      example: catalog.example,
      plan,
      existingSubscriptions: 'never modified',
    },
    null,
    2,
  ),
);
if (args.includes('--apply')) {
  if (catalog.example)
    throw new Error(
      'Replace the illustrative catalog and set example=false before selling',
    );
  const token = process.env.POLAR_ACCESS_TOKEN;
  if (!token)
    throw new Error(
      'POLAR_ACCESS_TOKEN is required for explicit synchronization',
    );
  await synchronize(environment, token);
}

async function synchronize(environment: Environment, token: string) {
  const path = new URL(`../bindings.${environment}.json`, import.meta.url);
  const client = createPolar({ environment, accessToken: token, timeout: 30 });
  const revisions = { ...bindings.revisions };
  let previous = await readFile(path, 'utf8');
  for (const action of plan) {
    const revision = catalog.revisions.find(
      (item) => item.id === action.revisionId,
    )!;
    const offer = catalog.offers.find((item) => item.id === revision.offerId)!;
    // Recover an interrupted create by stable metadata; never retry a failed
    // POST blindly. A subsequent explicit run first looks for the product.
    const existing = [];
    for await (const product of client.products.iterList({
      metadata: { tstack_revision: revision.id },
    }))
      existing.push(product);
    if (existing.length > 1)
      throw new Error(
        'Ambiguous revision; reconcile provider products manually',
      );
    const product =
      existing[0] ??
      (await client.products.create({
        name: `${offer.title} (${revision.id})`,
        description: offer.description,
        recurring_interval: revision.interval,
        recurring_interval_count: 1,
        prices: [
          {
            amount_type: 'fixed',
            price_amount: revision.amount,
            price_currency: revision.currency as models.PresentmentCurrency,
          },
        ],
        metadata: { tstack_revision: revision.id },
      }));
    const price = product.prices[0];
    if (
      product.is_archived ||
      product.recurring_interval !== revision.interval ||
      product.recurring_interval_count !== 1 ||
      product.prices.length !== 1 ||
      !price ||
      price.amount_type !== 'fixed' ||
      price.price_amount !== revision.amount ||
      price.price_currency !== revision.currency
    )
      throw new Error(
        'Provider revision differs; review manually, do not update it',
      );
    revisions[revision.id] = {
      productId: product.id,
      priceId: price.id,
      terms: terms(revision),
    };
    // Save after each successful create and reject concurrent local edits.
    if ((await readFile(path, 'utf8')) !== previous)
      throw new Error(
        'Bindings changed concurrently; reconcile before retrying',
      );
    const output = `${JSON.stringify({ environment, revisions }, null, 2)}\n`;
    const temporary = `${path.pathname}.${process.pid}.pending`;
    await writeFile(temporary, output, { flag: 'wx' });
    await rename(temporary, path);
    previous = output;
  }
}
