import { WorkerEnvironment } from "alchemy/Workers/WorkerEnvironment";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as HttpEffect from "effect/http/HttpEffect";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { createAuth, type AuthOptions } from "./auth.ts";

export const AuthRoutes = (trustedOrigins: readonly string[]) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const baseURL = yield* Config.String("BETTER_AUTH_URL").pipe(
        Config.option,
      );
      const secret = yield* Config.Redacted("BETTER_AUTH_SECRET").pipe(
        Config.option,
      );
      const emailFrom = yield* Config.String("EMAIL_FROM").pipe(
        Config.withDefault("auth@example.invalid"),
      );
      const cookieDomain = yield* Config.String("AUTH_COOKIE_DOMAIN").pipe(
        Config.option,
      );
      const cookiePrefix = yield* Config.String("AUTH_COOKIE_PREFIX").pipe(
        Config.withDefault("tstack-local"),
      );
      const organizationMode = yield* Config.Literals(
        ["individual", "collaborative"],
        "AUTH_ORGANIZATION_MODE",
      ).pipe(Config.withDefault("collaborative"));
      const env = yield* WorkerEnvironment;
      if (
        Option.isNone(baseURL) ||
        Option.isNone(secret) ||
        !env.IDENTITY_DB ||
        !env.EMAIL
      ) {
        return HttpRouter.add(
          "*",
          "/api/auth/*",
          HttpServerResponse.empty({ status: 503 }),
        );
      }
      const auth = createAuth({
        database: env.IDENTITY_DB as AuthOptions["database"],
        email: env.EMAIL as AuthOptions["email"],
        baseURL: baseURL.value,
        secret: Redacted.value(secret.value),
        emailFrom,
        trustedOrigins,
        cookieDomain: Option.getOrUndefined(cookieDomain),
        cookiePrefix,
        organizationMode,
      });
      return HttpRouter.add(
        "*",
        "/api/auth/*",
        HttpEffect.fromWebHandler(async (request) => {
          try {
            return await auth.handler(request);
          } catch {
            console.error("auth.request_failed");
            return new Response(null, { status: 500 });
          }
        }),
      );
    }),
  );
