import { Link, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { en } from "../../../i18n/en";
import type { Identity } from "../identity";
import { getAuthClient } from "../session";
import { recoveryMessage } from "./recovery-message";

export function SecurityPage({ user }: { user: Identity }) {
  const router = useRouter();
  const [mode, setMode] = useState("change");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(
    event: FormEvent<HTMLFormElement>,
    action: "password" | "email",
  ) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setMessage("");
    setError("");
    try {
      const auth = getAuthClient();
      const newPassword = String(form.get("newPassword"));
      const result =
        action === "email"
          ? await auth.changeEmail({
              newEmail: String(form.get("email")),
              callbackURL: `${window.location.origin}/account`,
            })
          : mode === "add"
            ? await auth.$fetch("/set-password", {
                method: "POST",
                body: { newPassword },
              })
            : await auth.changePassword({
                newPassword,
                currentPassword: String(form.get("currentPassword")),
                revokeOtherSessions: true,
              });
      if (result.error) {
        if (result.error.status === 401) {
          router.options.context.identity.reset();
          await router.navigate({ to: "/sign-in" });
        } else setError(recoveryMessage(result.error));
        return;
      }
      formElement.reset();
      setMessage(
        action === "email"
          ? en.auth.recovery.emailSent
          : en.auth.recovery.passwordSaved,
      );
    } catch {
      setError(en.auth.unavailable);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="auth-panel">
      <p className="eyebrow">{en.appName}</p>
      <h1>{en.auth.recovery.security}</h1>
      <p>{en.auth.recovery.securityDescription}</p>
      <p>{user.email}</p>
      <form onSubmit={(event) => void submit(event, "password")}>
        <fieldset disabled={pending}>
          <legend>{en.auth.password}</legend>
          <label>
            {en.auth.recovery.passwordAction}
            <select
              value={mode}
              onChange={(event) => setMode(event.target.value)}
            >
              <option value="change">{en.auth.recovery.changePassword}</option>
              <option value="add">{en.auth.recovery.addPassword}</option>
            </select>
          </label>
          <p>{en.auth.recovery.passwordless}</p>
          {mode === "change" && (
            <label>
              {en.auth.recovery.currentPassword}
              <input
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </label>
          )}
          <label>
            {en.auth.recovery.newPassword}
            <input
              name="newPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
            />
          </label>
          <button type="submit">
            {pending
              ? en.auth.working
              : mode === "add"
                ? en.auth.recovery.addPassword
                : en.auth.recovery.changePassword}
          </button>
        </fieldset>
      </form>
      <form onSubmit={(event) => void submit(event, "email")}>
        <fieldset disabled={pending}>
          <legend>{en.auth.email}</legend>
          <label>
            {en.auth.recovery.newEmail}
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <button type="submit">
            {pending ? en.auth.working : en.auth.recovery.changeEmail}
          </button>
        </fieldset>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="auth-links">
        <Link to="/sign-in">{en.auth.signIn}</Link>
        <Link to="/account">{en.auth.recovery.back}</Link>
      </div>
    </section>
  );
}
