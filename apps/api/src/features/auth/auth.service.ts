import * as Cloudflare from "@alchemy.run/cloudflare";
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { expo } from "@better-auth/expo";
import { requireMcpAuth } from "@better-auth/mcp";
import {
  changeEmail,
  deleteAccountEmail,
  resetPasswordEmail,
  signInEmail,
  verificationEmail,
} from "@tstack/emails";
import type { RuntimeContext } from "alchemy/RuntimeContext";
import { APIError, getOAuthState } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { createInsufficientScopeError } from "better-auth/oauth2";
import { customSession } from "better-auth/plugins/custom-session";
import { and, desc, eq, exists, inArray, ne, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import * as Config from "effect/Config";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import product from "../../../../../package.json" with { type: "json" };
import { authOptions } from "./auth.options.ts";
import * as schema from "./generated/schema.ts";

export type Principal = { id: string; email: string };
export type McpScope = "read" | "write";

// Only display metadata from an existing link, never proof of identity.
const decodeGooglePhoto = Schema.decodeUnknownOption(
  Schema.StringFromBase64Url.pipe(
    Schema.decodeTo(
      Schema.fromJsonString(
        Schema.Struct({
          picture: Schema.String.check(
            Schema.isPattern(/^https:\/\/lh\d+\.googleusercontent\.com\//i),
          ),
        }),
      ),
    ),
  ),
);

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
      const bundle = yield* Config.String("IOS_BUNDLE_IDENTIFIER").pipe(
        Config.withDefault(""),
        Config.map((value) => value.trim()),
      );
      const googleId = yield* Config.String("GOOGLE_CLIENT_ID").pipe(
        Config.withDefault(""),
      );
      const googleSecret = yield* Config.Redacted("GOOGLE_CLIENT_SECRET").pipe(
        Config.withDefault(Redacted.make("")),
      );
      const servicesId = yield* Config.String("APPLE_SERVICES_ID").pipe(
        Config.withDefault(""),
      );
      const teamId = yield* Config.String("APPLE_TEAM_ID").pipe(
        Config.withDefault(""),
      );
      const keyId = yield* Config.String("APPLE_KEY_ID").pipe(
        Config.withDefault(""),
      );
      const privateKey = yield* Config.Redacted("APPLE_PRIVATE_KEY").pipe(
        Config.withDefault(Redacted.make("")),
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
          servicesId &&
            servicesId !== bundle &&
            teamId &&
            keyId &&
            Redacted.value(privateKey)
            ? { servicesId, teamId, keyId, privateKey }
            : undefined,
        );
        const store = drizzle(connection);
        const auth = betterAuth({
          ...options,
          databaseHooks: {
            session: {
              create: {
                async before(session, context) {
                  if (
                    context?.path !== "/callback/:id" ||
                    !(await getOAuthState())?.serverContext?.mobileChallenge
                  )
                    return;
                  // A lost browser return must not leave a full-length device session.
                  return {
                    data: {
                      ...session,
                      expiresAt: new Date(Date.now() + 60_000),
                    },
                  };
                },
              },
            },
            account: {
              delete: {
                async before(target, context) {
                  if (context?.path !== "/unlink-account") return;
                  // Better Auth checks ownership and freshness, but two requests can
                  // both pass its account count check. Recheck in the delete itself.
                  const { account } = schema;
                  const enabled = context.context.socialProviders.map(
                    (p) => p.id,
                  );
                  const other = store
                    .select({ id: account.id })
                    .from(account)
                    .where(
                      and(
                        eq(account.userId, target.userId),
                        ne(account.id, target.id),
                        or(
                          inArray(account.providerId, enabled),
                          and(
                            eq(account.providerId, "credential"),
                            ne(account.password, ""),
                          ),
                        ),
                      ),
                    );
                  const removed = await store
                    .delete(account)
                    .where(
                      and(
                        eq(account.id, target.id),
                        eq(account.userId, target.userId),
                        ne(account.providerId, "credential"),
                        exists(other),
                      ),
                    )
                    .returning({ id: account.id })
                    .get();
                  if (!removed) throw new APIError("BAD_REQUEST");
                  return false;
                },
              },
            },
          },
          socialProviders: {
            apple: {
              enabled: !!bundle,
              clientId: bundle,
              async mapProfileToUser(profile) {
                // Better Auth has verified the signed nonce. Claim it once across Workers
                // for longer than Apple's one-hour token age plus clock tolerance.
                if (!("nonce" in profile) || typeof profile.nonce !== "string")
                  throw new APIError("UNAUTHORIZED");
                const used = await store
                  .insert(schema.verification)
                  .values({
                    id: `apple:${profile.nonce}`,
                    identifier: "apple-nonce",
                    value: "used",
                    expiresAt: new Date(Date.now() + 65 * 60_000),
                  })
                  .onConflictDoNothing()
                  .returning({ id: schema.verification.id })
                  .get();
                if (!used) throw new APIError("UNAUTHORIZED");
                if (profile.email) {
                  if (
                    profile.email_verified !== true &&
                    profile.email_verified !== "true"
                  )
                    throw new APIError("UNAUTHORIZED");
                  return {};
                }
                // Better Auth requires an address even when Apple only repeats the subject.
                const { account, user } = schema;
                const owner = await store
                  .select({ email: user.email })
                  .from(account)
                  .innerJoin(user, eq(user.id, account.userId))
                  .where(
                    and(
                      eq(account.providerId, "apple"),
                      eq(account.accountId, profile.sub),
                      eq(user.emailVerified, true),
                    ),
                  )
                  .get();
                if (!owner) throw new APIError("UNAUTHORIZED");
                return { email: owner.email, emailVerified: false };
              },
            },
            google: {
              enabled: !!googleId && !!Redacted.value(googleSecret),
              clientId: googleId,
              clientSecret: Redacted.value(googleSecret),
              includeGrantedScopes: false,
              mapProfileToUser(profile) {
                if (
                  profile.aud !== googleId ||
                  (profile.azp !== undefined && profile.azp !== googleId) ||
                  profile.email_verified !== true
                )
                  throw new APIError("UNAUTHORIZED");
                // The session derives the photo from the live link only.
                return { image: undefined };
              },
            },
          },
          user: {
            async validateUserInfo({ user, source }, context) {
              if (source.method !== "oauth" || source.action === "sign-in")
                return;
              const email = user.email?.toLowerCase();
              const link = (await getOAuthState())?.link;
              if (link) {
                // The session can outlive the address recorded when OAuth began.
                const current =
                  await context.context.internalAdapter.findUserById(
                    link.userId,
                  );
                if (
                  !current?.emailVerified ||
                  current.email.toLowerCase() !== link.email.toLowerCase()
                )
                  return { error: "link_failed" };
              }
              // Google may have verified an external mailbox only at registration.
              // Require an explicit link from a verified local account in that case.
              if (
                source.oauth?.providerId === "google" &&
                !link &&
                !email?.endsWith("@gmail.com") &&
                !source.oauth.profile?.hd
              )
                return { error: "sign_in_failed" };
            },
            deleteUser: {
              enabled: true,
              deleteTokenExpiresIn: 24 * 60 * 60,
              async sendDeleteAccountVerification({ user, token }) {
                // Keep the proof out of request logs and require an explicit POST from the app.
                const link = new URL("/delete-account", origins[0] ?? baseURL);
                link.hash = token;
                ctx.raw.waitUntil(
                  deliver(user.email, deleteAccountEmail(link.href)),
                );
              },
            },
          },
          plugins: [
            ...options.plugins,
            // Keep the authorization proxy and origin handling, but never copy cookies into deep links.
            { ...expo(), hooks: undefined },
            customSession(async ({ session, user }, context) => {
              // Internal authorization checks don't need a display image.
              if (!context.request) return { session, user };
              const { account } = schema;
              const google = await store
                .select({ token: account.idToken })
                .from(account)
                .where(
                  and(
                    eq(account.userId, user.id),
                    eq(account.providerId, "google"),
                  ),
                )
                .orderBy(desc(account.createdAt), account.id)
                .get();
              const photo = decodeGooglePhoto(google?.token?.split(".")[1]);
              const image = Option.isSome(photo) ? photo.value.picture : null;
              return { session, user: { ...user, image } };
            }),
          ],
          baseURL,
          secret: Redacted.value(secret),
          trustedOrigins: [...origins, `${product.scheme}://`],
          database: drizzleAdapter(store, {
            provider: "sqlite",
            schema,
          }),
        });
        const mcp = new URL("/mcp", baseURL).href;
        const account = new URL("/account", baseURL).href;
        async function verify(
          request: Request,
          resource: string,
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
                (claims.azp === "cli") !== (resource === account) ||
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
              if (!user?.emailVerified) return invalid();
              principal = { id: user.id, email: user.email };
              return new Response(null, { status: 204 });
            },
            { resource, challengeScopes: scope ? [scope] : [] },
          )(request);
          return principal ?? response;
        }
        return { auth, verify, mcp, account, store };
      });
      return Auth.of({
        mcpPrincipal: (request, scope) =>
          create([]).pipe(
            Effect.flatMap(({ verify, mcp }) =>
              Effect.tryPromise(() => verify(request, mcp, scope)),
            ),
            Effect.orElseSucceed(() => new Response(null, { status: 503 })),
          ),
        principal: Effect.fnUntraced(function* (headers) {
          const { auth, verify, account } = yield* create([]);
          if (headers.has("authorization")) {
            const result = yield* Effect.tryPromise({
              try: () =>
                verify(new Request(account, { headers }), account, "read"),
              catch: () => "unavailable" as const,
            });
            return result instanceof Response ? null : result;
          }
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
            const path = new URL(request.url).pathname;
            // Apple's cross-site POST only redirects. The subsequent GET
            // needs the browser's signed state cookie to complete sign-in.
            if (
              path === "/api/auth/callback/apple" &&
              request.method === "POST" &&
              request.headers.get("content-type")?.split(";")[0] ===
                "application/x-www-form-urlencoded"
            ) {
              const headers = new Headers(request.headers);
              headers.delete("cookie");
              request = new Request(request, { headers });
            }
            if (path === "/api/auth/device/code") {
              // The provider seeds the deployment-specific resource during initialization.
              await provider.auth.$context;
              await provider.store
                .insert(schema.oauthClientResource)
                .values({
                  id: `cli:${provider.account}`,
                  clientId: "cli",
                  resourceId: provider.account,
                })
                .onConflictDoNothing();
            }
            const tokenRequest = path === "/api/auth/oauth2/token";
            const cli =
              tokenRequest &&
              request.headers
                .get("content-type")
                ?.startsWith("application/x-www-form-urlencoded") &&
              (await request.clone().formData()).get("client_id") === "cli";
            const response = await provider.auth.handler(request);
            // Don't distinguish foreign identities from other rejected proofs.
            if (
              path === "/api/auth/link-social" &&
              [401, 409].includes(response.status)
            )
              return Response.json({ code: "LINK_FAILED" }, { status: 401 });
            if (
              path === "/api/auth/callback/google" ||
              path === "/api/auth/callback/apple"
            ) {
              const location = response.headers.get("location");
              const target = location && URL.parse(location);
              if (target && target.searchParams.has("error")) {
                // Preserve the exact signed consent query and mobile attempt.
                const code =
                  target.pathname === "/sign-in-methods"
                    ? "link_failed"
                    : "sign_in_failed";
                const redirect = new Response(response.body, response);
                redirect.headers.set(
                  "location",
                  target.href
                    .replace(/([?&])error=[^&#]*/g, `$1error=${code}`)
                    .replace(/&error_description=[^&#]*/g, ""),
                );
                return redirect;
              }
            }
            if (!response.ok || !tokenRequest) return response;
            const { access_token, refresh_token } = (await response
              .clone()
              .json()) as {
              access_token: string;
              refresh_token?: string;
            };
            const resource = cli ? provider.account : provider.mcp;
            const result = await provider.verify(
              new Request(resource, {
                headers: { authorization: `Bearer ${access_token}` },
              }),
              resource,
              cli ? "read" : undefined,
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
