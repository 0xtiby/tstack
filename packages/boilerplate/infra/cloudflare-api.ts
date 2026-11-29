import * as Cloudflare from '@alchemy.run/cloudflare';
import { CloudflareD1 } from '@alchemy.run/better-auth/CloudflareD1';
import { D1Layer } from '@alchemy.run/cloudflare/D1/SQL';
import { RemovalPolicy, RuntimeContext } from 'alchemy';
import { Config, Effect, Layer, Redacted } from 'effect';
import { HttpRouter, HttpServer, HttpServerResponse } from 'effect/http';
import { fileURLToPath } from 'node:url';
import { Auth, authLayer } from '../apps/api/src/lib/auth.js';
import { socialProvidersConfig } from '../apps/api/src/lib/config.js';
import { ApiRoutes, authenticatedCors } from '../apps/api/src/server.js';
import { topology } from './config.js';
import { deployment } from './settings.js';
import { emailCapture } from './project.js';
import { billingProviderLayer } from '../apps/api/src/features/billing/billing-provider.js';
import {
  AvatarStore,
  avatarStore,
} from '../apps/api/src/features/account/avatar-store.js';

export const Database = Effect.gen(function* () {
  const config = yield* deployment;
  return yield* Cloudflare.D1.Database('Database', {
    name: topology(config).names.database,
    migrations: fileURLToPath(
      new URL('../apps/api/migrations', import.meta.url),
    ),
  }).pipe(RemovalPolicy.protect());
});

export const Avatars = Effect.gen(function* () {
  const config = yield* deployment;
  return yield* Cloudflare.R2.Bucket('Avatars', {
    name: topology(config).names.avatars,
    publicAccess: false,
  }).pipe(RemovalPolicy.protect());
});

// Better Auth constructs its actual instance lazily per Worker execution.
// Force its context to initialize before any route can claim readiness. Never
// capture an event's auth instance in a module-level promise/cache.
const AuthReadiness = Layer.unwrap(
  Effect.gen(function* () {
    const auth = yield* Auth;
    return HttpRouter.middleware(
      (httpEffect) =>
        Effect.gen(function* () {
          const instance = yield* auth.auth.pipe(
            Effect.provide(RuntimeContext.phantom),
          );
          yield* Effect.promise(() => instance.$context);
        }).pipe(
          Effect.matchCauseEffect({
            onFailure: () =>
              Effect.succeed(
                HttpServerResponse.text('Service unavailable', { status: 503 }),
              ),
            onSuccess: () => httpEffect,
          }),
          Effect.map(HttpServerResponse.setHeader('cache-control', 'no-store')),
        ),
      { global: true },
    );
  }),
);

export default class Api extends Cloudflare.Worker<Api>()(
  'Api',
  Effect.gen(function* () {
    const config = yield* deployment;
    const turnstileSecret = yield* Config.Redacted('TURNSTILE_SECRET_KEY').pipe(
      Config.withDefault(Redacted.make('')),
    );
    return {
      name: topology(config).names.api,
      main: import.meta.url,
      compatibility: { flags: ['nodejs_compat'] },
      domain: { name: config.domains.api, zoneId: config.zoneId },
      workersDev: { enabled: false, previewsEnabled: false },
      env: {
        DEPLOY_CONFIG: JSON.stringify(config),
        EMAIL_CAPTURE_ORIGIN: topology(config).origins.website,
        EMAIL_CAPTURE_PROTECTION: emailCapture.protection,
        EMAIL_CAPTURE_LIMIT: String(emailCapture.limit),
        TURNSTILE_HOSTNAME: config.domains.website,
        TURNSTILE_ACTION: emailCapture.action,
        TURNSTILE_SECRET_KEY: turnstileSecret,
      },
    };
  }),
  Effect.gen(function* () {
    const config = yield* deployment;
    const { origins } = topology(config);
    const database = yield* Database;
    const bucket = yield* Cloudflare.R2.ReadWriteBucket(yield* Avatars);
    // Resolve the binding inside the request, not during resource synthesis.
    const raw = () =>
      Effect.runPromise(
        bucket.raw.pipe(Effect.provide(RuntimeContext.phantom)),
      );
    const avatars = avatarStore({
      head: async (key) => (await raw()).head(key),
      get: async (key) => (await raw()).get(key),
      put: async (key, bytes, options) =>
        (await raw()).put(key, bytes, options),
      delete: async (key) => (await raw()).delete(key),
    });
    const d1 = yield* Cloudflare.D1.QueryDatabase(database);
    const sender = yield* Cloudflare.Email.SendEmail('AuthEmail', {
      allowedSenderAddresses: [config.emailFrom],
    });
    const email = yield* Cloudflare.Email.Send(sender);
    const socialProviders = yield* socialProvidersConfig;
    const fetch = yield* HttpRouter.toHttpEffect(
      Layer.mergeAll(
        ApiRoutes,
        AuthReadiness,
        authenticatedCors(origins.web),
      ).pipe(
        Layer.provide(
          authLayer({
            baseURL: origins.api,
            webOrigin: origins.web,
            preLaunch: config.preLaunch,
            socialProviders,
            migrate: true,
            deleteAccountData: (userId) =>
              Effect.runPromise(avatars.delete(userId)),
            async sendEmail(message) {
              await Effect.runPromise(
                email
                  .send({
                    from: config.emailFrom,
                    to: message.to,
                    subject: message.subject,
                    text: message.text,
                    html: message.html,
                  })
                  .pipe(Effect.provide(RuntimeContext.phantom)),
              );
            },
          }).pipe(Layer.provide(CloudflareD1(database))),
        ),
        Layer.provide(
          billingProviderLayer(
            origins.web,
            config.stage === 'production' ? 'production' : 'sandbox',
          ),
        ),
        Layer.provide(D1Layer(d1)),
        Layer.provide(Layer.succeed(AvatarStore, avatars)),
      ),
    ).pipe(Effect.provide(HttpServer.layerServices));
    return { fetch };
  }).pipe(
    Effect.provide(Cloudflare.D1.QueryDatabaseBinding),
    Effect.provide(Cloudflare.Email.SendBinding),
    Effect.provide(Cloudflare.R2.ReadWriteBucketBinding),
  ),
) {}
