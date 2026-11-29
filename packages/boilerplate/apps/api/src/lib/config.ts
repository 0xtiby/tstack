import { Config, Effect, Redacted, Schema } from 'effect';

const Port = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 65535 }));

export const socialProvidersConfig = Effect.gen(function* () {
  const githubId = yield* Config.String('GITHUB_CLIENT_ID').pipe(
    Config.withDefault(''),
  );
  const githubSecret = yield* Config.Redacted('GITHUB_CLIENT_SECRET').pipe(
    Config.withDefault(Redacted.make('')),
  );
  const twitterId = yield* Config.String('TWITTER_CLIENT_ID').pipe(
    Config.withDefault(''),
  );
  const twitterSecret = yield* Config.Redacted('TWITTER_CLIENT_SECRET').pipe(
    Config.withDefault(Redacted.make('')),
  );
  return {
    ...(githubId && Redacted.value(githubSecret)
      ? {
          github: {
            clientId: githubId,
            clientSecret: Redacted.value(githubSecret),
          },
        }
      : {}),
    ...(twitterId && Redacted.value(twitterSecret)
      ? {
          twitter: {
            clientId: twitterId,
            clientSecret: Redacted.value(twitterSecret),
          },
        }
      : {}),
  };
});

export const apiConfig = Effect.gen(function* () {
  const port = yield* Config.schema(Port, 'PORT').pipe(
    Config.withDefault(4000),
  );
  const filename = yield* Config.String('DATABASE_PATH').pipe(
    Config.withDefault('tstack.sqlite'),
  );
  const webOrigin = yield* Config.String('WEB_ORIGIN').pipe(
    Config.withDefault('http://localhost:3000'),
  );
  const baseURL = yield* Config.String('BETTER_AUTH_URL').pipe(
    Config.withDefault(webOrigin),
  );
  const emailDirectory = yield* Config.String('AUTH_EMAIL_DIRECTORY').pipe(
    Config.withDefault('.local/emails'),
  );
  const secret = yield* Config.Redacted('BETTER_AUTH_SECRET');
  if (Redacted.value(secret).length < 32) {
    return yield* Effect.fail(
      new Error('BETTER_AUTH_SECRET must contain at least 32 characters'),
    );
  }
  const socialProviders = yield* socialProvidersConfig;
  const preLaunch = yield* Config.Boolean('PRE_LAUNCH').pipe(
    Config.withDefault(false),
  );
  return {
    port,
    filename,
    webOrigin,
    baseURL,
    secret,
    emailDirectory,
    socialProviders,
    preLaunch,
  };
});
