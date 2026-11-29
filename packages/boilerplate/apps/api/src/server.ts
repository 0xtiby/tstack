import { Effect, Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { RuntimeContext } from 'alchemy';
import {
  HttpMiddleware,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from 'effect/http';
import { Api } from './contract.js';
import { Auth } from './lib/auth.js';
import { HealthHandlers } from './features/system/system.handlers.js';
import { AccountHandlers } from './features/account/account.handlers.js';
import {
  EmailCaptureHandlers,
  EmailCaptureCors,
} from './features/email-capture/email-capture.handlers.js';
import {
  BillingHandlers,
  BillingWebhooks,
} from './features/billing/billing.handlers.js';

const AuthRoutes = Layer.unwrap(
  Effect.gen(function* () {
    const auth = yield* Auth;
    return HttpRouter.add(
      '*',
      '/api/auth/*',
      auth.fetch.pipe(Effect.provide(RuntimeContext.phantom)),
    );
  }),
);

// The commercial origin is permitted only by EmailCaptureCors. In particular,
// its OPTIONS requests must not be swallowed by the authenticated web CORS.
export const authenticatedCors = (webOrigin: string) => {
  const cors = HttpMiddleware.cors({
    allowedOrigins: (origin) => origin === webOrigin,
    allowedMethods: ['GET', 'POST', 'OPTIONS'],
    credentials: true,
  });
  return HttpRouter.middleware(
    (effect) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        return yield* request.url.split('?')[0] === '/public/email-captures'
          ? effect
          : cors(effect);
      }),
    { global: true },
  );
};

export const ApiRoutes = Layer.mergeAll(
  HttpApiBuilder.layer(Api, {
    openapiPath: '/openapi.json',
  }).pipe(
    Layer.provide(
      Layer.mergeAll(
        HealthHandlers,
        AccountHandlers,
        BillingHandlers,
        EmailCaptureHandlers,
      ),
    ),
  ),
  AuthRoutes,
  BillingWebhooks,
  EmailCaptureCors,
  HttpRouter.middleware(
    (httpEffect) =>
      httpEffect.pipe(
        Effect.map(HttpServerResponse.setHeader('cache-control', 'no-store')),
      ),
    { global: true },
  ),
);
