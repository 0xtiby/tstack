import * as Cloudflare from "@alchemy.run/cloudflare";
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { expo } from "@better-auth/expo";
import { requireMcpAuth } from "@better-auth/mcp";
import {
  changeEmail,
  resetPasswordEmail,
  signInEmail,
  verificationEmail,
} from "@tstack/emails";
import type { RuntimeContext } from "alchemy/RuntimeContext";
import { betterAuth } from "better-auth/minimal";
import { createInsufficientScopeError } from "better-auth/oauth2";
import { drizzle } from "drizzle-orm/d1";
import * as Config from "effect/Config";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import { authOptions } from "./auth.options.ts";
import * as schema from "./generated/schema.ts";

export type Principal = { id: string; email: string };
export type McpScope = "read" | "write";

function validLifetime(issued?: number, expires?: number) {
  return (
    issued !== undefined &&
    expires !== undefined &&
    issued <= Math.floor(Date.now() / 1000) &&
    expires > issued &&
    expires - issued <= 300
  );
}

type Grant = { scopes: string[]; resources: string[] };

function includesGrant(
  consent: Grant | null,
  resource: string,
  scope: string,
  refresh: boolean,
) {
  return (
    consent?.resources?.includes(resource) &&
    (!refresh || consent.scopes.includes("offline_access")) &&
    scope.split(" ").every((right) => consent.scopes.includes(right))
  );
}

export class Auth extends Context.Service<
  Auth,
  {
    mcpPrincipal: (
      request: Request,
      scope: McpScope,
    ) => Effect.Effect<Principal | Response, never, RuntimeContext>;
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
        const options = authOptions(
          async ({ email, otp, type }) => {
            const render = {
              "change-email": changeEmail,
              "email-verification": verificationEmail,
              "forget-password": resetPasswordEmail,
              "sign-in": signInEmail,
            }[type];
            ctx.raw.waitUntil(deliver(email, render(otp)));
          },
          new URL(baseURL).origin,
          origins[0],
        );
        const auth = betterAuth({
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
        const resource = new URL("/mcp", baseURL).href;
        async function verify(
          request: Request,
          scope?: McpScope,
          refresh = false,
        ) {
          let principal: Principal | undefined;
          const response = await requireMcpAuth(
            auth,
            async (_, claims) => {
              const invalid = () =>
                new Response(null, {
                  status: 401,
                  headers: {
                    "www-authenticate": 'Bearer error="invalid_token"',
                  },
                });
              if (
                claims.aud !== resource ||
                !claims.sub ||
                typeof claims.azp !== "string" ||
                !validLifetime(claims.iat, claims.exp) ||
                typeof claims.scope !== "string"
              )
                return invalid();
              const { adapter, internalAdapter } = await auth.$context;
              // A rotated refresh token can outlive the original consent. Check the current grant on issue and use.
              const consent = await adapter.findOne<Grant>({
                model: "oauthConsent",
                where: [
                  { field: "clientId", value: claims.azp },
                  { field: "userId", value: claims.sub },
                ],
              });
              if (!includesGrant(consent, resource, claims.scope, refresh))
                return invalid();
              if (scope && !claims.scope.split(" ").includes(scope))
                throw createInsufficientScopeError([scope]);
              const user = await internalAdapter.findUserById(claims.sub);
              if (!user) return invalid();
              principal = { id: user.id, email: user.email };
              return new Response(null, { status: 204 });
            },
            { resource, challengeScopes: scope ? [scope] : [] },
          )(request);
          return principal ?? response;
        }
        return { auth, verify, resource };
      });
      return Auth.of({
        mcpPrincipal: (request, scope) =>
          create([]).pipe(
            Effect.flatMap(({ verify }) =>
              Effect.tryPromise(() => verify(request, scope)),
            ),
            Effect.orElseSucceed(() => new Response(null, { status: 503 })),
          ),
        principal: Effect.fnUntraced(function* (headers) {
          const { auth } = yield* create([]);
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
          const provider = yield* create(origins).pipe(
            Effect.orElseSucceed(() => null),
          );
          if (!provider) return new Response(null, { status: 503 });
          return yield* Effect.tryPromise(async () => {
            const response = await provider.auth.handler(request);
            if (
              !response.ok ||
              new URL(request.url).pathname !== "/api/auth/oauth2/token"
            )
              return response;
            const { access_token, refresh_token } = (await response
              .clone()
              .json()) as {
              access_token: string;
              refresh_token?: string;
            };
            const result = await provider.verify(
              new Request(provider.resource, {
                headers: { authorization: `Bearer ${access_token}` },
              }),
              undefined,
              Boolean(refresh_token),
            );
            if (result instanceof Response)
              return Response.json({ error: "invalid_grant" }, { status: 400 });
            return response;
          }).pipe(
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
