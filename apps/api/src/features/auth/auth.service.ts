import * as Cloudflare from "@alchemy.run/cloudflare";
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { expo } from "@better-auth/expo";
import { changeEmail, signInEmail, verificationEmail } from "@tstack/emails";
import type { RuntimeContext } from "alchemy/RuntimeContext";
import { betterAuth } from "better-auth/minimal";
import { drizzle } from "drizzle-orm/d1";
import * as Config from "effect/Config";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import { authOptions } from "./auth.options.ts";
import * as schema from "./generated/schema.ts";

export type Principal = { id: string; email: string };

export class Auth extends Context.Service<
  Auth,
  {
    principal: (
      headers: Headers,
    ) => Effect.Effect<Principal | null, "unavailable", RuntimeContext>;
    handle: (
      request: Request,
      origins: readonly string[],
    ) => Effect.Effect<Response, never, RuntimeContext>;
  }
>()("api/Auth") {
  static readonly layer = Layer.effect(
    Auth,
    Effect.gen(function* () {
      const database = yield* Cloudflare.D1.Database("DB", {
        migrations: "./migrations",
      });
      const db = yield* Cloudflare.D1.QueryDatabase(database);
      const mail = yield* Cloudflare.Email.Send(
        yield* Cloudflare.Email.SendEmail("EMAIL"),
      );
      const secret = yield* Config.Redacted("BETTER_AUTH_SECRET").pipe(
        Config.withDefault(Redacted.make("")),
      );
      const baseURL = yield* Config.String("BETTER_AUTH_URL").pipe(
        Config.withDefault(""),
      );
      const from = yield* Config.String("EMAIL_FROM").pipe(
        Config.withDefault(""),
      );
      const create = Effect.fnUntraced(function* (origins: readonly string[]) {
        const connection = yield* db.raw;
        const sender = yield* mail.raw;
        if (
          !connection ||
          !sender ||
          !baseURL ||
          !from ||
          Redacted.value(secret).length < 32
        ) {
          return yield* Effect.fail("unavailable" as const);
        }
        const ctx = yield* Cloudflare.WorkerExecutionContext;
        const deliver = async (
          to: string,
          message: ReturnType<typeof signInEmail>,
        ) => {
          try {
            await sender.send({ from, to, ...message });
          } catch {
            console.error("auth.email.delivery_failed");
          }
        };
        const options = authOptions(async ({ email, otp, type }) => {
          const render =
            type === "change-email"
              ? changeEmail
              : type === "email-verification"
                ? verificationEmail
                : signInEmail;
          ctx.raw.waitUntil(deliver(email, render(otp)));
        });
        return betterAuth({
          ...options,
          plugins: [...options.plugins, expo()],
          baseURL,
          secret: Redacted.value(secret),
          trustedOrigins: [...origins, "tstack-mobile://"],
          database: drizzleAdapter(drizzle(connection), {
            provider: "sqlite",
            schema,
          }),
        });
      });
      return Auth.of({
        principal: Effect.fnUntraced(function* (headers) {
          const auth = yield* create([]);
          const session = yield* Effect.tryPromise({
            try: () =>
              auth.api.getSession({ headers, query: { disableRefresh: true } }),
            catch: () => "unavailable" as const,
          });
          return session?.user.emailVerified
            ? { id: session.user.id, email: session.user.email }
            : null;
        }),
        handle: Effect.fnUntraced(function* (request, origins) {
          const auth = yield* create(origins).pipe(
            Effect.orElseSucceed(() => null),
          );
          if (!auth) return new Response(null, { status: 503 });
          return yield* Effect.tryPromise(() => auth.handler(request)).pipe(
            Effect.orElseSucceed(() => new Response(null, { status: 500 })),
          );
        }),
      });
    }),
  ).pipe(
    Layer.provide([
      Cloudflare.D1.QueryDatabaseBinding,
      Cloudflare.Email.SendBinding,
    ]),
  );
}
