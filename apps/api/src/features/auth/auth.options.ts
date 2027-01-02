import { Buffer } from "node:buffer";
import { createHash, sign } from "node:crypto";
import { mcp } from "@better-auth/mcp";
import { oauthDeviceAuthorization } from "@better-auth/oauth-provider";
import {
  APIError,
  addOAuthServerContext,
  createAuthEndpoint,
  createAuthMiddleware,
  getAuthoritativeSessionFromCtx,
  getOAuthState,
  getSessionFromCtx,
} from "better-auth/api";
import { expireCookie, setSessionCookie } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";
import { verifyProviderIdToken, type OAuthProvider } from "better-auth/oauth2";
import { emailOTP, type EmailOTPOptions } from "better-auth/plugins/email-otp";
import { jwt } from "better-auth/plugins/jwt";
import { apple } from "better-auth/social-providers";
import { getAuthStateVerificationIdentifier } from "better-auth";
import * as Redacted from "effect/Redacted";
import { z } from "zod";
import product from "../../../../../package.json" with { type: "json" };

const day = 24 * 60 * 60;
const appOrigin = `${product.scheme}://`;

function mobileChallenge(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64");
}

function isAppReturn(url: string) {
  return (
    url.startsWith(appOrigin) &&
    /^\/(account|sessions|change-email|delete-account|device|consent|sign-in-methods)?\?attempt=[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      url.slice(appOrigin.length),
    )
  );
}

type AppleWeb = {
  servicesId: string;
  keyId: string;
  teamId: string;
  privateKey: Redacted.Redacted<string>;
};

function browserProvider(
  providers: OAuthProvider[],
  id: string,
  config?: AppleWeb,
): OAuthProvider {
  const native = providers.find((p) => p.id === id);
  if (!native) throw new APIError("NOT_FOUND");
  if (id !== "apple") return native;
  if (!config) throw new APIError("NOT_FOUND");
  const { servicesId, keyId, teamId, privateKey } = config;
  const iat = Math.floor(Date.now() / 1000);
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const data = `${encode({ alg: "ES256", kid: keyId })}.${encode({
    iss: teamId,
    sub: servicesId,
    aud: "https://appleid.apple.com",
    iat,
    exp: iat + 300,
  })}`;
  const signature = sign("sha256", Buffer.from(data), {
    key: Redacted.value(privateKey),
    dsaEncoding: "ieee-p1363",
  });
  const browser = apple({
    clientId: servicesId,
    clientSecret: `${data}.${signature.toString("base64url")}`,
  });
  return {
    ...native,
    requiresIdTokenNonce: true,
    async createAuthorizationURL(input) {
      const url = await browser.createAuthorizationURL(input);
      if (input.idTokenNonce) url.searchParams.set("nonce", input.idTokenNonce);
      return url;
    },
    validateAuthorizationCode: browser.validateAuthorizationCode,
    async getUserInfo(tokens) {
      // Apple's default mapper only decodes the exchanged token. Verify it before
      // sharing the native subject lookup and single-use nonce check.
      if (
        !tokens.idToken ||
        !tokens.expectedIdTokenNonce ||
        !(await verifyProviderIdToken(
          browser,
          tokens.idToken,
          tokens.expectedIdTokenNonce,
        ))
      )
        return null;
      return native.getUserInfo(tokens);
    },
  };
}

export function requirePasswordComplexity(password: string) {
  if (
    !/\p{Lu}/u.test(password) ||
    !/\d/.test(password) ||
    !/[\p{P}\p{S}]/u.test(password)
  ) {
    throw new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD" });
  }
}

export const authOptions = (
  sendVerificationOTP: EmailOTPOptions["sendVerificationOTP"],
  origin = "http://localhost",
  web = origin,
  appleWeb?: AppleWeb,
) => ({
  appName: product.displayName,
  logger: { disabled: true },
  session: { expiresIn: 7 * day, updateAge: day, freshAge: day },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  emailVerification: { sendOnSignIn: true, autoSignInAfterVerification: true },
  advanced: {
    ipAddress: { ipAddressHeaders: ["cf-connecting-ip"], ipv6Subnet: 128 },
  },
  rateLimit: {
    enabled: true,
    storage: "database" as const,
    customRules: {
      "/sign-up/email": { max: 3, window: 60 },
      "/sign-in/email": { max: 3, window: 60 },
    },
  },
  // Let Effect sanitize unexpected errors before the HTTP router logs SQL parameters.
  onAPIError: { throw: true },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const link = ctx.path === "/link-social";
      if (link) {
        const current = await getAuthoritativeSessionFromCtx(ctx);
        if (!current?.user.emailVerified) throw new APIError("UNAUTHORIZED");
      }
      if (link || ctx.path === "/sign-in/social") {
        const {
          provider,
          idToken,
          callbackURL,
          errorCallbackURL,
          disableRedirect,
          ...extra
        } = ctx.body;
        if (provider === "apple" && idToken) {
          if (Object.keys(ctx.body).length !== 2)
            throw new APIError("BAD_REQUEST");
          if (!idToken.nonce || idToken.accessToken || idToken.refreshToken)
            throw new APIError("UNAUTHORIZED");
          return;
        }
        if (
          idToken ||
          Object.keys(extra).length ||
          typeof callbackURL !== "string" ||
          errorCallbackURL !== callbackURL
        )
          throw new APIError("FORBIDDEN");
        const source = ctx.headers?.get("origin");
        if (source === appOrigin) {
          const verifier = z
            .uuidv4()
            .safeParse(ctx.headers?.get("x-mobile-verifier"));
          if (
            !disableRedirect ||
            !verifier.success ||
            !isAppReturn(callbackURL) ||
            (link && !callbackURL.startsWith(`${appOrigin}/sign-in-methods?`))
          )
            throw new APIError("FORBIDDEN");
          await addOAuthServerContext({
            mobileChallenge: mobileChallenge(verifier.data),
          });
        } else if (
          source !== web ||
          disableRedirect !== undefined ||
          URL.parse(callbackURL)?.origin !== web ||
          (link && callbackURL !== `${web}/sign-in-methods`)
        ) {
          throw new APIError("FORBIDDEN");
        }
        ctx.body.additionalData = { providerId: provider };
        ctx.context.socialProviders = [
          browserProvider(ctx.context.socialProviders, provider, appleWeb),
        ];
        return;
      }
      const proxy = ctx.path === "/expo-authorization-proxy";
      if (proxy || ctx.path === "/callback/:id") {
        const adapter = ctx.context.internalAdapter;
        const url = proxy ? URL.parse(ctx.query?.authorizationURL) : null;
        const state = proxy
          ? url?.searchParams.get("state")
          : (ctx.query?.state ?? ctx.body?.state);
        if (ctx.query?.oauthState || (proxy && !state))
          throw new APIError("FORBIDDEN");
        const record =
          state &&
          (await adapter.findVerificationValue(
            getAuthStateVerificationIdentifier(state),
          ));
        if (!record || record.expiresAt <= new Date()) {
          if (proxy) throw new APIError("FORBIDDEN");
          const fallback =
            state &&
            (await adapter.consumeVerificationValue(
              `mobile-return:${ctx.params?.id}:${state}`,
            ));
          throw ctx.redirect(
            fallback && isAppReturn(fallback.value)
              ? `${fallback.value}&error=sign_in_failed`
              : `${web}/account?error=sign_in_failed`,
          );
        }
        const issued = JSON.parse(record.value);
        const id = issued.providerId;
        if (
          (!proxy && ctx.params?.id !== id) ||
          (id === "apple" && !issued.idTokenNonce)
        )
          throw new APIError("FORBIDDEN");
        const browser = browserProvider(
          ctx.context.socialProviders,
          id,
          appleWeb,
        );
        if (url) {
          // Never mint a new state cookie for a Web sign-in.
          if (!isAppReturn(issued.callbackURL)) throw new APIError("FORBIDDEN");
          const expected = await browser.createAuthorizationURL({
            state,
            codeVerifier: issued.codeVerifier,
            idTokenNonce: issued.idTokenNonce,
            redirectURI: `${ctx.context.baseURL}/callback/${id}`,
          });
          if (expected.href !== url.href) throw new APIError("FORBIDDEN");
          // Expo needs the original attempt even after OAuth state cleanup.
          // Keep only the validated failure destination, never an authorization grant.
          await adapter.createVerificationValue({
            identifier: `mobile-return:${id}:${state}`,
            value: issued.callbackURL,
            expiresAt: new Date(Date.now() + 60 * 60_000),
          });
          ctx.context.socialProviders = [browser];
          return;
        }
        // Better Auth converts Apple's form POST into a GET. Omit the unsigned profile.
        if (ctx.body) delete ctx.body.user;
        if (ctx.query) delete ctx.query.user;
        // A null profile uses Better Auth's validated error return.
        ctx.context.socialProviders = [
          {
            ...browser,
            getUserInfo: (tokens) =>
              browser.getUserInfo(tokens).catch((error: unknown) => {
                if (
                  error instanceof APIError &&
                  error.status === "UNAUTHORIZED"
                )
                  return null;
                throw error;
              }),
          },
        ];
        return;
      }
      if (ctx.path === "/device/code") {
        if (
          ctx.body?.client_id !== "cli" ||
          Object.keys(ctx.body).length !== 1 ||
          !ctx.headers?.get("content-type")?.startsWith("application/json")
        )
          throw new APIError("BAD_REQUEST");
        return {
          context: {
            body: {
              client_id: "cli",
              scope: "read offline_access",
              resource: `${origin}/account`,
            },
          },
        };
      }
      // Better Auth otherwise reports success even for a foreign or unknown token.
      if (ctx.path === "/revoke-session") {
        const current = await getAuthoritativeSessionFromCtx(ctx);
        if (!current) throw new APIError("UNAUTHORIZED");
        const target = await ctx.context.internalAdapter.findSession(
          ctx.body.token,
        );
        if (target?.session.userId !== current.user.id)
          throw new APIError("FORBIDDEN");
      }
      if (
        ctx.path === "/sign-up/email" ||
        ctx.path === "/email-otp/reset-password"
      )
        requirePasswordComplexity(ctx.body.password);
      if (ctx.path === "/change-password") {
        requirePasswordComplexity(ctx.body.newPassword);
        ctx.body.revokeOtherSessions = true;
      }
      if (
        ctx.path === "/update-user" &&
        (typeof ctx.body?.name !== "string" ||
          Object.keys(ctx.body).length !== 1)
      ) {
        throw new APIError("BAD_REQUEST");
      }
      if (
        ctx.path === "/oauth2/consent" &&
        ctx.body?.accept &&
        !ctx.body.scope
          ?.split(" ")
          .some((scope: string) => scope === "read" || scope === "write")
      ) {
        throw new APIError("BAD_REQUEST", { code: "invalid_scope" });
      }
      if (
        ctx.path === "/email-otp/send-verification-otp" &&
        ctx.body?.type !== "sign-in"
      ) {
        const session = await getSessionFromCtx(ctx);
        if (
          ctx.body?.type !== "email-verification" ||
          !session ||
          session.user.email !== ctx.body.email
        )
          throw new APIError("BAD_REQUEST");
        // Email OTP rotates per destination. Restarting must also retire abandoned destinations.
        const prefix = `change-email-otp-${session.user.id}:`;
        await ctx.context.adapter.deleteMany({
          model: "verification",
          where: [
            { field: "identifier", operator: "gte", value: prefix },
            {
              field: "identifier",
              operator: "lt",
              value: `${prefix}\u{10ffff}`,
            },
          ],
        });
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/callback/:id") return;
      const state = await getOAuthState();
      if (!state || !isAppReturn(state.callbackURL)) return;
      // The browser owns only the OAuth state cookie, never the app session.
      ctx.context.responseHeaders?.delete("set-cookie");
      expireCookie(ctx, ctx.context.createAuthCookie("state"));
      await ctx.context.internalAdapter.deleteVerificationByIdentifier(
        `mobile-return:${ctx.params?.id}:${ctx.query?.state}`,
      );
      const session = ctx.context.newSession;
      if (!session || state.link) return;
      const challenge = state.serverContext?.mobileChallenge;
      if (typeof challenge !== "string") throw new APIError("FORBIDDEN");
      const code = crypto.randomUUID();
      await ctx.context.internalAdapter.createVerificationValue({
        identifier: `mobile:${code}:${challenge}`,
        value: session.session.token,
        expiresAt: session.session.expiresAt,
      });
      ctx.setHeader("location", `${state.callbackURL}&code=${code}`);
    }),
  },
  plugins: [
    {
      id: "mobile-session",
      endpoints: {
        exchangeMobileSession: createAuthEndpoint(
          "/mobile/exchange",
          {
            method: "POST",
            body: z.object({ code: z.uuidv4(), verifier: z.uuidv4() }),
          },
          async (ctx) => {
            if (ctx.headers?.get("origin") !== appOrigin)
              throw new APIError("FORBIDDEN");
            const { code, verifier } = ctx.body;
            const adapter = ctx.context.internalAdapter;
            const grant = await adapter.consumeVerificationValue(
              `mobile:${code}:${mobileChallenge(verifier)}`,
            );
            const session = grant && (await adapter.findSession(grant.value));
            if (!session || session.session.expiresAt <= new Date())
              throw new APIError("UNAUTHORIZED");
            const active = await adapter.updateSession(session.session.token, {
              expiresAt: new Date(
                Date.now() + ctx.context.sessionConfig.expiresIn * 1000,
              ),
              userAgent: ctx.headers.get("user-agent") ?? "",
              ipAddress: ctx.headers.get("cf-connecting-ip") ?? "",
            });
            if (!active) throw new APIError("UNAUTHORIZED");
            await setSessionCookie(ctx, {
              session: active,
              user: session.user,
            });
            return ctx.json({ success: true });
          },
        ),
      },
    },
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      resource: `${origin}/mcp`,
      resources: [`${origin}/account`],
      loginPage: `${web}/consent`,
      consentPage: `${web}/consent`,
      scopes: ["read", "write", "offline_access"],
      clientRegistrationDefaultScopes: ["read"],
      clientRegistrationAllowedScopes: ["read", "write", "offline_access"],
      clientRegistrationDefaultApplicationType: "infer",
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      allowPublicClientPrelogin: true,
      accessTokenExpiresIn: 300,
      refreshTokenReuseInterval: 0,
      grantTypes: ["authorization_code", "refresh_token"],
    }),
    oauthDeviceAuthorization({
      verificationUri: `${web}/device`,
      expiresIn: "10m",
    }),
    emailOTP({
      overrideDefaultEmailVerification: true,
      otpLength: 6,
      changeEmail: { enabled: true, verifyCurrentEmail: true },
      generateOTP({ type }, ctx) {
        if (type !== "change-email") return undefined;
        let code: string;
        do {
          code = generateRandomString(6, "0-9");
        } while (code === ctx?.body?.otp);
        return code;
      },
      expiresIn: 300,
      allowedAttempts: 3,
      rateLimit: { max: 3, window: 60 },
      resendStrategy: "rotate",
      storeOTP: "hashed",
      sendVerificationOTP,
    }),
  ],
});
