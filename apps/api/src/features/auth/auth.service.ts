import * as Cloudflare from "@alchemy.run/cloudflare";
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { signInEmail } from "@tstack/emails";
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

export class Auth extends Context.Service<
  Auth,
  {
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
      return Auth.of({
        handle: Effect.fnUntraced(function* (request, origins) {
          const connection = yield* db.raw;
          const sender = yield* mail.raw;
          if (
            !connection ||
            !sender ||
            !baseURL ||
            !from ||
            Redacted.value(secret).length < 32
          ) {
            return new Response(null, { status: 503 });
          }
          const ctx = yield* Cloudflare.WorkerExecutionContext;
          const deliver = async (to: string, otp: string) => {
            try {
              await sender.send({ from, to, ...signInEmail(otp) });
            } catch {
              console.error("auth.email.delivery_failed");
            }
          };
          const auth = betterAuth({
            ...authOptions(async ({ email, otp }) => {
              ctx.raw.waitUntil(deliver(email, otp));
            }),
            baseURL,
            secret: Redacted.value(secret),
            trustedOrigins: [...origins],
            database: drizzleAdapter(drizzle(connection), {
              provider: "sqlite",
              schema,
            }),
          });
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
