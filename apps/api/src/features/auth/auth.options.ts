import { mcp } from "@better-auth/mcp";
import { oauthDeviceAuthorization } from "@better-auth/oauth-provider";
import {
  APIError,
  createAuthMiddleware,
  getAuthoritativeSessionFromCtx,
  getSessionFromCtx,
} from "better-auth/api";
import { generateRandomString } from "better-auth/crypto";
import { emailOTP, type EmailOTPOptions } from "better-auth/plugins/email-otp";
import { jwt } from "better-auth/plugins/jwt";
import product from "../../../../../package.json" with { type: "json" };

const day = 24 * 60 * 60;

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
      const social =
        ctx.path === "/sign-in/social" || ctx.path === "/link-social";
      if (ctx.path === "/link-social") {
        const current = await getAuthoritativeSessionFromCtx(ctx);
        if (!current?.user.emailVerified) throw new APIError("UNAUTHORIZED");
        if (
          ctx.body.provider === "apple" &&
          Object.keys(ctx.body).some(
            (key) => key !== "provider" && key !== "idToken",
          )
        )
          throw new APIError("BAD_REQUEST");
      }
      if (social && ctx.body?.provider === "apple") {
        const proof = ctx.body.idToken;
        if (!proof?.nonce || proof.accessToken || proof.refreshToken)
          throw new APIError("UNAUTHORIZED");
      }
      if (social && ctx.body.provider === "google") {
        // Native clients submit a proof directly. Only Web may start a redirect.
        const { idToken, callbackURL, errorCallbackURL } = ctx.body;
        const fields = idToken
          ? ["provider", "idToken"]
          : ["provider", "callbackURL", "errorCallbackURL"];
        if (
          Object.keys(ctx.body).some((key) => !fields.includes(key)) ||
          (idToken && Object.keys(idToken).some((key) => key !== "token")) ||
          (!idToken &&
            (!callbackURL?.startsWith(`${web}/`) ||
              (ctx.path === "/link-social" &&
                callbackURL !== `${web}/sign-in-methods`) ||
              errorCallbackURL !== callbackURL))
        )
          throw new APIError("BAD_REQUEST");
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
  },
  plugins: [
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
