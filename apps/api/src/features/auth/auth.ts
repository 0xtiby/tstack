import type { D1Database, SendEmail } from "@cloudflare/workers-types";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { openAPI } from "better-auth/plugins/open-api";
import { drizzle } from "drizzle-orm/d1";
import { en } from "../../i18n/en.ts";
import { accountRecovery, hash } from "./auth-recovery.ts";
import { authOTP } from "./auth-otp.ts";
import {
  organizationsAdapter,
  organizationsBefore,
  organizationsPlugin,
} from "../organizations/organizations.ts";
import * as schema from "./auth.schema.ts";
import { requireRecentAuthentication } from "./auth-session.ts";

export interface AuthOptions {
  database: D1Database;
  email: Pick<SendEmail, "send">;
  baseURL: string;
  secret: string;
  emailFrom: string;
  trustedOrigins: readonly string[];
  cookieDomain?: string;
  cookiePrefix: string;
  organizationMode?: "individual" | "collaborative";
}

export function createAuth(options: AuthOptions) {
  const db = options.database;
  const recovery = accountRecovery(options);
  const collaborationEnabled = options.organizationMode !== "individual";
  return betterAuth({
    appName: "TStack",
    baseURL: options.baseURL,
    secret: options.secret,
    plugins: [
      openAPI(),
      recovery.plugin,
      authOTP(options),
      organizationsPlugin(collaborationEnabled),
    ],
    trustedOrigins: [...options.trustedOrigins],
    database: (config: BetterAuthOptions) =>
      organizationsAdapter(
        drizzleAdapter(drizzle(db), {
          provider: "sqlite",
          schema,
          transaction: false,
        })(config),
        db,
      ),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: recovery.sendResetPassword,
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 24 * 60 * 60,
      autoSignInAfterVerification: false,
      sendVerificationEmail: recovery.sendVerificationEmail,
    },
    session: {
      expiresIn: 30 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
      freshAge: 15 * 60,
      cookieCache: { enabled: false },
    },
    user: { changeEmail: { enabled: true } },
    account: { accountLinking: { enabled: false } },
    advanced: {
      cookiePrefix: options.cookiePrefix,
      useSecureCookies: new URL(options.baseURL).protocol === "https:",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      ...(options.cookieDomain
        ? {
            crossSubDomainCookies: {
              enabled: true,
              domain: options.cookieDomain,
            },
          }
        : {}),
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (
          [
            "/change-password",
            "/set-password",
            "/change-email",
            "/link-social",
            "/unlink-account",
            "/delete-user",
          ].includes(ctx.path)
        ) {
          await requireRecentAuthentication(ctx);
        }
        if (ctx.path.startsWith("/organization/"))
          return organizationsBefore(ctx, collaborationEnabled);
        if (ctx.path === "/sign-out") {
          const token = await ctx.getSignedCookie(
            ctx.context.authCookies.sessionToken.name,
            ctx.context.secret,
          );
          // Native sign-out swallows adapter failures. Revoke durably first.
          if (token)
            await db
              .prepare("DELETE FROM session WHERE token = ?")
              .bind(token)
              .run();
        }
        if (
          ctx.path === "/sign-up/email" &&
          typeof ctx.body?.email === "string"
        ) {
          // Retry only an unverified registration whose credential write failed.
          await db
            .prepare(
              `DELETE FROM user WHERE email = ? AND email_verified = 0
            AND NOT EXISTS (SELECT 1 FROM account WHERE user_id = user.id)
            AND NOT EXISTS (SELECT 1 FROM session WHERE user_id = user.id)
            AND NOT EXISTS (SELECT 1 FROM identity_provision WHERE user_id = user.id)`,
            )
            .bind(ctx.body.email.toLowerCase())
            .run();
        }
        if (ctx.path !== "/verify-email") return;
        const token = ctx.query?.token;
        if (typeof token !== "string")
          throw new APIError("BAD_REQUEST", {
            message: en.auth.invalidVerification,
          });
        const consumed = await db
          .prepare(
            "DELETE FROM email_link WHERE hash = ? AND expires_at > ? RETURNING hash",
          )
          .bind(await hash(token), Date.now())
          .first();
        if (!consumed)
          throw new APIError("BAD_REQUEST", {
            message: en.auth.invalidVerification,
          });
      }),
    },
    logger: { disabled: true },
    // Better Call otherwise prints unknown adapter errors with SQL parameters.
    onAPIError: { throw: true },
  });
}
