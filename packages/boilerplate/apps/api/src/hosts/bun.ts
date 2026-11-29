import { SQLite } from '@alchemy.run/better-auth/SQLite';
import { Database as AuthDatabase } from '@alchemy.run/better-auth/Database';
import type { Database } from 'bun:sqlite';
import { HttpRouter, HttpServer, HttpServerResponse } from 'effect/http';
import { Context, Effect, Layer, Scope } from 'effect';
import { authLayer, type AuthOptions } from '../lib/auth.js';
import { databaseLayer } from '../lib/database.js';
import { migrateSqlite } from '../lib/migrate-sqlite.js';
import { ApiRoutes, authenticatedCors } from '../server.js';
import { localEmail } from './local-email.js';
import { localAvatars } from './local-avatars.js';
import { AvatarStore } from '../features/account/avatar-store.js';
import { billingProviderLayer } from '../features/billing/billing-provider.js';
import { CaptureLocalTesting } from '../features/email-capture/email-capture.config.js';

export const makeBunApi = Effect.fn('makeBunApi')(function* (
  options: AuthOptions & {
    filename: string;
    migrationsDirectory?: string;
    emailDirectory?: string;
  },
) {
  // Initialize once in the host's scope, not in the first HTTP request's
  // context: the cached router must never retain that request's identity.
  const context = yield* Effect.context<Scope.Scope>();
  const handler = yield* Effect.cached(
    Effect.gen(function* () {
      yield* migrateSqlite(options).pipe(Effect.scoped);
      const avatars = Context.get(
        yield* Layer.build(localAvatars(`${options.filename}.avatars`)),
        AvatarStore,
      );
      return yield* HttpRouter.toHttpEffect(
        ApiRoutes.pipe(
          Layer.provide(Layer.succeed(CaptureLocalTesting, true)),
          Layer.provide(Layer.succeed(AvatarStore, avatars)),
          Layer.provide(
            authLayer({
              ...options,
              migrate: false,
              deleteAccountData: (userId) =>
                Effect.runPromise(avatars.delete(userId)),
              sendEmail:
                options.sendEmail ??
                localEmail(options.emailDirectory ?? '.local/emails'),
            }).pipe(
              Layer.updateService(AuthDatabase, (database) => ({
                ...database,
                runtime: database.runtime.pipe(
                  Effect.tap((connection) =>
                    Effect.sync(() => {
                      // SQLite's connection-local default disables plugin cascades.
                      (connection as Database).exec('PRAGMA foreign_keys = ON');
                    }),
                  ),
                ),
              })),
              Layer.provide(SQLite(options.filename)),
            ),
          ),
          Layer.provide(billingProviderLayer(options.webOrigin)),
          Layer.provide(databaseLayer(options.filename)),
          Layer.merge(authenticatedCors(options.webOrigin)),
        ),
      ).pipe(Effect.provide(HttpServer.layerServices));
    }).pipe(Effect.updateContext<never, Scope.Scope>(() => context)),
  );
  return {
    fetch: Effect.matchCauseEffect(handler, {
      onFailure: () =>
        Effect.succeed(
          HttpServerResponse.jsonUnsafe(
            { message: 'Storage is unavailable' },
            { status: 503, headers: { 'cache-control': 'no-store' } },
          ),
        ),
      onSuccess: (fetch) => fetch,
    }),
  };
});
