import { Config, Context, Effect, Layer, Redacted } from 'effect';
import { createPolar, type Polar } from '@polar-sh/sdk/2026-10';
import {
  catalog,
  getBindings,
  type Catalog,
  type Bindings,
  type Environment,
} from '@tstack/billing';

export class BillingProvider extends Context.Service<
  BillingProvider,
  {
    environment: Environment;
    catalog: Catalog;
    bindings: Bindings;
    client: Polar | null;
    webhookSecret: string;
    webOrigin: string;
  }
>()('api/BillingProvider') {}

export const billingProviderLayer = (
  webOrigin: string,
  deployedEnvironment?: Environment,
) =>
  Layer.effect(
    BillingProvider,
    Effect.gen(function* () {
      const environment =
        deployedEnvironment ??
        (yield* Config.Literals(
          ['sandbox', 'production'],
          'POLAR_ENVIRONMENT',
        ).pipe(Config.withDefault('sandbox')));
      const token = yield* Config.Redacted('POLAR_ACCESS_TOKEN').pipe(
        Config.withDefault(Redacted.make('')),
      );
      const secret = yield* Config.Redacted('POLAR_WEBHOOK_SECRET').pipe(
        Config.withDefault(Redacted.make('')),
      );
      return {
        environment,
        catalog,
        bindings: getBindings(environment),
        client: Redacted.value(token)
          ? createPolar({
              environment,
              accessToken: Redacted.value(token),
              timeout: 15,
            })
          : null,
        webhookSecret: Redacted.value(secret),
        webOrigin,
      };
    }),
  );
