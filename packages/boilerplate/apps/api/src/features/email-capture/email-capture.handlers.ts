import { ByteSize, Effect, Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import {
  HttpMiddleware,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from 'effect/http';
import { Api } from '../../contract.js';
import { captureOrigin } from './email-capture.config.js';
import { emailCaptureService } from './email-capture.service.js';

export const EmailCaptureHandlers = HttpApiBuilder.group(
  Api,
  'emailCapture',
  Effect.fnUntraced(function* (handlers) {
    const captureEmail = yield* emailCaptureService;
    return handlers.handle('captureEmail', ({ payload }) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        return yield* captureEmail(payload, request.headers.origin);
      }),
    );
  }),
);

export const EmailCaptureCors = Layer.unwrap(
  Effect.gen(function* () {
    const origin = yield* captureOrigin;
    const cors = HttpMiddleware.cors({
      allowedOrigins: (value) => value === origin,
      allowedMethods: ['POST', 'OPTIONS'],
      allowedHeaders: ['content-type'],
      credentials: false,
    });
    return HttpRouter.middleware(
      (effect) =>
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest;
          const path = request.url.split('?')[0];
          return yield* path === '/public/email-captures'
            ? cors(effect).pipe(
                Effect.provideService(
                  HttpServerRequest.MaxBodySize,
                  ByteSize.kibibytes(8),
                ),
              )
            : effect;
        }).pipe(
          Effect.map(HttpServerResponse.setHeader('cache-control', 'no-store')),
        ),
      { global: true },
    );
  }),
);
