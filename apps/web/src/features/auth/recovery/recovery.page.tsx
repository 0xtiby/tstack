import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { en } from "../../../i18n/en";
import { broadcastIdentityChange, getAuthClient } from "../session";
import { recoveryMessage } from "./recovery-message";

export function ForgotPasswordPage() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    setPending(true);
    setError("");
    setSent(false);
    try {
      const result = await getAuthClient().requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (result.error)
        setError(
          result.error.status === 429 ? en.auth.throttled : en.auth.unavailable,
        );
      else setSent(true);
    } catch {
      setError(en.auth.unavailable);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="auth-panel">
      <p className="eyebrow">{en.appName}</p>
      <h1>{en.auth.recovery.forgotHeading}</h1>
      <p>{en.auth.recovery.forgotDescription}</p>
      <form onSubmit={(event) => void submit(event)}>
        <fieldset disabled={pending}>
          <label>
            {en.auth.email}
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <button type="submit">
            {pending ? en.auth.working : en.auth.recovery.sendLink}
          </button>
        </fieldset>
      </form>
      {sent && <p role="status">{en.auth.recovery.sent}</p>}
      {error && <p role="alert">{error}</p>}
      <Link to="/sign-in">{en.auth.signIn}</Link>
    </section>
  );
}

export function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get("token"),
  );
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    // Fragments never reach SSR. Remove the secret from browser history, too.
    const clearFragment = () =>
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
    const receiveLink = () => {
      setToken(new URLSearchParams(window.location.hash.slice(1)).get("token"));
      setDone(false);
      setError("");
      clearFragment();
    };
    clearFragment();
    window.addEventListener("hashchange", receiveLink);
    return () => window.removeEventListener("hashchange", receiveLink);
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const newPassword = String(
      new FormData(event.currentTarget).get("password"),
    );
    setPending(true);
    setError("");
    try {
      const result = await getAuthClient().resetPassword({
        token,
        newPassword,
      });
      if (result.error) {
        setError(recoveryMessage(result.error));
        return;
      }
      setToken(null);
      router.options.context.identity.reset();
      broadcastIdentityChange();
      setDone(true);
    } catch {
      setError(en.auth.unavailable);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="auth-panel">
      <p className="eyebrow">{en.appName}</p>
      <h1>{en.auth.recovery.reset}</h1>
      {done ? (
        <p role="status">{en.auth.recovery.resetDone}</p>
      ) : (
        <>
          <p>{en.auth.recovery.resetDescription}</p>
          {token ? (
            <form onSubmit={(event) => void submit(event)}>
              <fieldset disabled={pending}>
                <label>
                  {en.auth.recovery.newPassword}
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                  />
                </label>
                <button type="submit">
                  {pending ? en.auth.working : en.auth.recovery.reset}
                </button>
              </fieldset>
            </form>
          ) : (
            <p role="alert">{en.auth.recovery.invalidLink}</p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="auth-links">
        <Link to="/sign-in">{en.auth.signIn}</Link>
        {!done && (
          <Link to="/forgot-password">{en.auth.recovery.sendLink}</Link>
        )}
      </div>
    </section>
  );
}
