import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint, setPassword } from "better-auth/api";
import { signJWT, verifyJWT } from "better-auth/crypto";
import { en } from "../../i18n/en.ts";
import type { AuthOptions } from "./auth.ts";

export async function hash(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function accountRecovery(options: AuthOptions) {
  const db = options.database;
  async function sendLink(
    kind: "verification" | "reset",
    data: { user: { email: string }; url: string; token: string },
  ) {
    const addressHash = await hash(data.user.email.toLowerCase());
    const now = Date.now();
    const reserved = await db
      .prepare(
        `INSERT INTO email_throttle(address_hash, sent_at) VALUES (?, ?)
      ON CONFLICT(address_hash) DO UPDATE SET sent_at = excluded.sent_at
      WHERE email_throttle.sent_at <= ? RETURNING address_hash`,
      )
      .bind(addressHash, now, now - 60_000)
      .first();
    const discardReset = () =>
      db
        .prepare("DELETE FROM verification WHERE identifier = ?")
        .bind(`reset-password:${data.token}`)
        .run();
    if (!reserved) {
      if (kind === "reset") await discardReset();
      return;
    }
    let { token, url } = data;
    if (kind === "reset") {
      // Better Auth already checked redirectTo against its trusted origins.
      const callback = new URL(url).searchParams.get("callbackURL");
      if (callback) {
        const destination = new URL(callback, options.baseURL);
        destination.hash = new URLSearchParams({ token }).toString();
        url = destination.href;
      }
    } else {
      const payload = await verifyJWT<Record<string, unknown>>(
        token,
        options.secret,
      );
      if (payload?.updateTo) {
        // A resend must not revive a consumed JWT from the same second.
        token = await signJWT(
          { ...payload, jti: crypto.randomUUID() },
          options.secret,
          24 * 60 * 60,
        );
        const link = new URL(url);
        link.searchParams.set("token", token);
        url = link.href;
      }
      await db
        .prepare(
          "INSERT OR IGNORE INTO email_link(hash, expires_at) VALUES (?, ?)",
        )
        .bind(await hash(token), now + 24 * 60 * 60 * 1000)
        .run();
    }
    try {
      await options.email.send({
        from: options.emailFrom,
        to: data.user.email,
        subject:
          kind === "reset"
            ? en.auth.resetPasswordSubject
            : en.auth.verifyEmailSubject,
        text: url,
      });
    } catch {
      await db.batch([
        db
          .prepare("DELETE FROM email_link WHERE hash = ?")
          .bind(await hash(token)),
        db
          .prepare(
            "DELETE FROM email_throttle WHERE address_hash = ? AND sent_at = ?",
          )
          .bind(addressHash, now),
      ]);
      if (kind === "reset") {
        await discardReset();
        // Delivery errors must not reveal whether a recovery address exists.
        console.error("auth.recovery_delivery_failed");
        return;
      }
      throw new Error(en.auth.emailUnavailable);
    }
  }
  return {
    sendVerificationEmail: (data: {
      user: { email: string };
      url: string;
      token: string;
    }) => sendLink("verification", data),
    sendResetPassword: (data: {
      user: { email: string };
      url: string;
      token: string;
    }) => sendLink("reset", data),
    plugin: {
      id: "account-recovery",
      endpoints: {
        addPassword: createAuthEndpoint(
          "/set-password",
          {
            method: "POST",
            body: setPassword.options.body,
            use: setPassword.options.use,
          },
          async (ctx) => {
            return setPassword({ ...ctx, asResponse: false });
          },
        ),
      },
    } satisfies BetterAuthPlugin,
  };
}
