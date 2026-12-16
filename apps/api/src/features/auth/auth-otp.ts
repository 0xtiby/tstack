import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP } from "better-auth/plugins/email-otp";
import { en } from "../../i18n/en.ts";
import type { AuthOptions } from "./auth.ts";

async function hash(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function authOTP(options: AuthOptions) {
  const reservations = new WeakMap<
    object,
    { addressHash: string; at: number }
  >();
  const plugin = emailOTP({
    otpLength: 6,
    expiresIn: 300,
    allowedAttempts: 3,
    storeOTP: { hash },
    resendStrategy: "rotate",
    async sendVerificationOTP({ email, otp }, ctx) {
      try {
        await options.email.send({
          from: options.emailFrom,
          to: email,
          subject: en.auth.otp.subject,
          text: otp,
        });
      } catch {
        const reservation = ctx?.request
          ? reservations.get(ctx.request)
          : undefined;
        if (reservation) {
          await options.database.batch([
            options.database
              .prepare(
                "DELETE FROM verification WHERE identifier = ? AND substr(value, 1, 65) = ?",
              )
              .bind(`sign-in-otp-${email}`, `${await hash(otp)}:`),
            options.database
              .prepare(
                "DELETE FROM email_throttle WHERE address_hash = ? AND sent_at = ?",
              )
              .bind(reservation.addressHash, reservation.at),
          ]);
        }
        throw new APIError("SERVICE_UNAVAILABLE", {
          message: en.auth.emailUnavailable,
        });
      }
    },
  });
  return {
    ...plugin,
    hooks: {
      ...plugin.hooks,
      before: [
        {
          matcher: (ctx: { path?: string }) =>
            ctx.path === "/email-otp/send-verification-otp" ||
            ctx.path === "/sign-in/email-otp",
          handler: createAuthMiddleware(async (ctx) => {
            if (ctx.path === "/sign-in/email-otp") {
              if (typeof ctx.body?.email === "string") {
                // Better Auth uses a strict < comparison; expiry is exclusive here.
                await options.database
                  .prepare(
                    "DELETE FROM verification WHERE identifier = ? AND expires_at <= ?",
                  )
                  .bind(
                    `sign-in-otp-${ctx.body.email.toLowerCase()}`,
                    Date.now(),
                  )
                  .run();
              }
              return;
            }
            if (ctx.body?.type !== "sign-in") {
              throw new APIError("BAD_REQUEST", {
                message: en.auth.otp.invalidType,
              });
            }
            const email = ctx.body?.email;
            if (typeof email !== "string") return;
            const addressHash = await hash(email.toLowerCase());
            const now = Date.now();
            // Reserve before Better Auth rotates the stored code, across isolates.
            const reserved = await options.database
              .prepare(
                `INSERT INTO email_throttle(address_hash, sent_at) VALUES (?, ?)
            ON CONFLICT(address_hash) DO UPDATE SET sent_at = excluded.sent_at
            WHERE email_throttle.sent_at <= ? RETURNING address_hash`,
              )
              .bind(addressHash, now, now - 60_000)
              .first();
            if (!reserved)
              throw new APIError("TOO_MANY_REQUESTS", {
                message: en.auth.otp.throttled,
              });
            if (ctx.request)
              reservations.set(ctx.request, { addressHash, at: now });
            // The default background helper swallows delivery errors, even when awaited.
            // This context belongs to this endpoint call, not the shared auth instance.
            ctx.context.runInBackgroundOrAwait = async (promise) => {
              await promise;
            };
          }),
        },
      ],
    },
    // Password recovery and verification links keep their existing policies.
    endpoints: {
      sendVerificationOTP: plugin.endpoints.sendVerificationOTP,
      signInEmailOTP: plugin.endpoints.signInEmailOTP,
    },
  };
}
