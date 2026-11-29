import { ByteSize, Effect, Layer, Schema } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import {
  HttpMiddleware,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from 'effect/http';
import { SqlClient } from 'effect/sql';
import { Api } from '../../contract.js';
import { captureConfig, captureOrigin } from './email-capture.config.js';
import {
  CaptureChallenge,
  CaptureForbidden,
  CaptureInvalid,
  CaptureLimited,
  CaptureUnavailable,
} from './email-capture.schema.js';

const unavailable = () =>
  new CaptureUnavailable({
    message: 'Email capture is unavailable. Please try again later.',
  });
const challenge = () =>
  new CaptureChallenge({
    message: 'Complete a new security check and try again.',
  });
const Verification = Schema.Struct({
  success: Schema.Boolean,
  hostname: Schema.optional(Schema.String),
  action: Schema.optional(Schema.String),
  'error-codes': Schema.optional(Schema.Array(Schema.String)),
});

export const EmailCaptureHandlers = HttpApiBuilder.group(
  Api,
  'emailCapture',
  Effect.fnUntraced(function* (handlers) {
    const sql = yield* SqlClient.SqlClient;
    return handlers.handle('captureEmail', ({ payload }) =>
      Effect.gen(function* () {
        const config = yield* captureConfig.pipe(Effect.mapError(unavailable));
        const request = yield* HttpServerRequest.HttpServerRequest;
        if (request.headers.origin !== config.origin)
          return yield* new CaptureForbidden({
            message: 'Untrusted request origin',
          });
        const source = Object.hasOwn(config.sources, payload.source)
          ? config.sources[payload.source]
          : undefined;
        if (!source || source.consentVersion !== payload.consentVersion)
          return yield* new CaptureInvalid({
            message:
              'This consent form is no longer available. Reload the page.',
          });
        // Atomic shared-window admission in one SQL statement; client headers,
        // email changes and Worker isolate churn cannot reset this global quota.
        const admitted = yield* sql<{ attempts: number }>`
      INSERT INTO email_capture_quota (id, window_start, attempts)
      VALUES (1, unixepoch(), 1)
      ON CONFLICT(id) DO UPDATE SET
        attempts = CASE WHEN window_start <= unixepoch() - 60 THEN 1 ELSE attempts + 1 END,
        window_start = CASE WHEN window_start <= unixepoch() - 60 THEN unixepoch() ELSE window_start END
      WHERE window_start <= unixepoch() - 60 OR attempts < ${config.limit}
      RETURNING attempts
    `.pipe(Effect.mapError(unavailable));
        if (!admitted.length)
          return yield* new CaptureLimited({
            message: 'Too many requests. Wait one minute before trying again.',
          });
        if (config.protection !== 'disabled') {
          if (!payload.turnstileToken) return yield* challenge();
          const verification = yield* Effect.tryPromise({
            try: async () => {
              const response = await fetch(
                'https://challenges.cloudflare.com/turnstile/v0/siteverify',
                {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({
                    secret: config.secret,
                    response: payload.turnstileToken,
                  }),
                  signal: AbortSignal.timeout(8000),
                },
              );
              if (!response.ok) throw new Error('Siteverify unavailable');
              return response.json() as Promise<unknown>;
            },
            catch: unavailable,
          }).pipe(
            Effect.flatMap(Schema.decodeUnknownEffect(Verification)),
            Effect.mapError(unavailable),
          );
          if (!verification.success) {
            const codes = verification['error-codes'] ?? [];
            if (
              codes.some((code) =>
                [
                  'internal-error',
                  'missing-input-secret',
                  'invalid-input-secret',
                  'bad-request',
                ].includes(code),
              )
            )
              return yield* unavailable();
            return yield* challenge();
          }
          // Official dummy keys return example.com and no action, never a production bypass.
          if (
            config.protection === 'test'
              ? verification.hostname !== 'example.com'
              : verification.hostname !== config.hostname ||
                verification.action !== config.action
          )
            return yield* challenge();
        }
        yield* sql`INSERT INTO email_captures (email, source, consent_version, purpose, consent_text)
      VALUES (${payload.email.toLowerCase()}, ${payload.source}, ${source.consentVersion}, ${source.purpose}, ${source.consentText})
      ON CONFLICT(email, source, consent_version) DO NOTHING`.pipe(
          Effect.mapError(unavailable),
        );
        return { accepted: true as const };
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
