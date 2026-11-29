import { Config, Context, Effect, Redacted, Schema } from 'effect';

// Hosts explicitly opt into test mode; deployed Workers never do.
export const CaptureLocalTesting = Context.Reference<boolean>(
  'api/CaptureLocalTesting',
  { defaultValue: () => false },
);

const Sources = Schema.Record(
  Schema.String,
  Schema.Struct({
    consentVersion: Schema.NonEmptyString,
    purpose: Schema.NonEmptyString,
    consentText: Schema.NonEmptyString,
  }),
);
export const captureConfig = Effect.gen(function* () {
  const origin = yield* Config.String('EMAIL_CAPTURE_ORIGIN').pipe(
    Config.withDefault('http://localhost:4323'),
  );
  const protection = yield* Config.Literals(
    ['managed', 'test', 'disabled'],
    'EMAIL_CAPTURE_PROTECTION',
  ).pipe(Config.withDefault('managed'));
  const secret = yield* Config.Redacted('TURNSTILE_SECRET_KEY').pipe(
    Config.withDefault(Redacted.make('')),
  );
  const hostname = yield* Config.String('TURNSTILE_HOSTNAME').pipe(
    Config.withDefault(''),
  );
  const action = yield* Config.String('TURNSTILE_ACTION').pipe(
    Config.withDefault('email_capture'),
  );
  const limit = yield* Config.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000 })),
    'EMAIL_CAPTURE_LIMIT',
  ).pipe(Config.withDefault(30));
  const json = yield* Config.String('EMAIL_CAPTURE_SOURCES').pipe(
    Config.withDefault(
      JSON.stringify({
        website: {
          consentVersion: 'updates-v1',
          purpose: 'Product updates',
          consentText: 'I agree to receive product updates by email.',
        },
        'pre-launch': {
          consentVersion: 'updates-v1',
          purpose: 'Product updates',
          consentText: 'I agree to receive product updates by email.',
        },
      }),
    ),
  );
  const sources = yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(Sources),
  )(json);
  const url = yield* Effect.try(() => new URL(origin));
  if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol))
    return yield* Effect.fail(new Error('Invalid capture origin'));
  const localTesting = yield* CaptureLocalTesting;
  const key = Redacted.value(secret);
  if (protection === 'test' && (!localTesting || !/^[123]x0+AA$/.test(key)))
    return yield* Effect.fail(new Error('Test keys are local only'));
  if (
    protection === 'managed' &&
    (!key ||
      /^[123]x0+AA$/.test(key) ||
      !hostname ||
      !/^[a-zA-Z0-9_-]{1,32}$/.test(action))
  )
    return yield* Effect.fail(new Error('Turnstile configuration required'));
  return { origin, protection, secret: key, hostname, action, limit, sources };
});

// CORS can still explain a protection/config failure to the configured website.
export const captureOrigin = Config.String('EMAIL_CAPTURE_ORIGIN').pipe(
  Config.withDefault('http://localhost:4323'),
);
