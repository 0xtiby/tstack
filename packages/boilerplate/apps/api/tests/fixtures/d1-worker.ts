import type { D1Database, R2Bucket } from '@cloudflare/workers-types';
import { Database } from '@alchemy.run/better-auth/Database';
import { D1Layer } from '@alchemy.run/cloudflare/D1/SQL';
import { ConfigProvider, Effect, Layer } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';
import { ApiRoutes } from '../../src/server.js';
import { authLayer } from '../../src/lib/auth.js';
import { BillingProvider } from '../../src/features/billing/billing-provider.js';
import { billingFixture } from './billing.js';
import {
  AvatarStore,
  avatarStore,
} from '../../src/features/account/avatar-store.js';

export default {
  async fetch(
    request: Request,
    env: {
      DB: D1Database;
      AVATARS: R2Bucket;
      PRE_LAUNCH?: boolean;
      TEST_OAUTH?: boolean;
      CAPTURE_CONFIG?: string;
    },
  ) {
    const avatars = avatarStore(env.AVATARS);
    const application = HttpRouter.toWebHandler(
      ApiRoutes.pipe(
        Layer.provide(Layer.succeed(AvatarStore, avatars)),
        Layer.provide(
          authLayer({
            secret: 'd1-test-secret-not-for-production-29385',
            baseURL: 'http://localhost:3000',
            webOrigin: 'http://localhost:3000',
            preLaunch: env.PRE_LAUNCH ?? false,
            socialProviders: env.TEST_OAUTH
              ? {
                  github: {
                    clientId: 'offline-github',
                    clientSecret: 'offline-secret',
                  },
                  twitter: {
                    clientId: 'offline-twitter',
                    clientSecret: 'offline-secret',
                  },
                }
              : {},
            deleteAccountData: (userId) =>
              Effect.runPromise(avatars.delete(userId)),
            async sendEmail(message) {
              const response = await fetch('https://mailbox.example.test', {
                method: 'POST',
                body: JSON.stringify(message),
              });
              if (!response.ok) throw new Error('Email delivery unavailable');
            },
          }).pipe(
            Layer.provide(
              Layer.succeed(Database, {
                provider: 'sqlite',
                runtime: Effect.succeed(env.DB),
              }),
            ),
          ),
        ),
        Layer.provide(Layer.succeed(BillingProvider, billingFixture)),
        Layer.provide(D1Layer(Effect.succeed(env.DB))),
        Layer.provide(
          env.CAPTURE_CONFIG
            ? ConfigProvider.layer(
                ConfigProvider.fromUnknown(JSON.parse(env.CAPTURE_CONFIG)),
              )
            : Layer.empty,
        ),
        Layer.provide(HttpServer.layerServices),
      ),
      { disableLogger: true },
    );
    try {
      return await application.handler(request);
    } finally {
      await application.dispose();
    }
  },
};
