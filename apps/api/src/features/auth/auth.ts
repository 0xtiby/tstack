import type { D1Database, SendEmail } from "@cloudflare/workers-types";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { openAPI } from "better-auth/plugins/open-api";
import { drizzle } from "drizzle-orm/d1";
import { en } from "../../i18n/en.ts";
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
}

async function hash(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function createAuth(options: AuthOptions) {
  const db = options.database;
  return betterAuth({
    appName: "TStack",
    baseURL: options.baseURL,
    secret: options.secret,
    plugins: [openAPI()],
    trustedOrigins: [...options.trustedOrigins],
    database: drizzleAdapter(drizzle(db), {
      provider: "sqlite",
      schema,
      transaction: false,
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 24 * 60 * 60,
      autoSignInAfterVerification: false,
      sendVerificationEmail: async ({ user, url, token }) => {
        const addressHash = await hash(user.email.toLowerCase());
        const now = Date.now();
        const reserved = await db
          .prepare(
            `INSERT INTO email_throttle(address_hash, sent_at) VALUES (?, ?)
          ON CONFLICT(address_hash) DO UPDATE SET sent_at = excluded.sent_at
          WHERE email_throttle.sent_at <= ? RETURNING address_hash`,
          )
          .bind(addressHash, now, now - 60_000)
          .first();
        if (!reserved) return;
        const tokenHash = await hash(token);
        await db
          .prepare(
            "INSERT OR IGNORE INTO email_link(hash, expires_at) VALUES (?, ?)",
          )
          .bind(tokenHash, now + 24 * 60 * 60 * 1000)
          .run();
        try {
          await options.email.send({
            from: options.emailFrom,
            to: user.email,
            subject: en.auth.verifyEmailSubject,
            text: url,
          });
        } catch {
          await db.batch([
            db.prepare("DELETE FROM email_link WHERE hash = ?").bind(tokenHash),
            db
              .prepare(
                "DELETE FROM email_throttle WHERE address_hash = ? AND sent_at = ?",
              )
              .bind(addressHash, now),
          ]);
          throw new Error(en.auth.emailUnavailable);
        }
      },
    },
    session: {
      expiresIn: 30 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
      freshAge: 15 * 60,
      cookieCache: { enabled: false },
    },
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
