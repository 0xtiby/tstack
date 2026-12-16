import { Link, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { en } from "../../../i18n/en";
import {
  broadcastIdentityChange,
  getAuthClient,
  type safeReturnPath,
} from "../session";

export function AuthPage({
  mode,
  returnTo = "/account",
  verified,
}: {
  mode: "sign-in" | "sign-up";
  returnTo?: ReturnType<typeof safeReturnPath>;
  verified?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const signingUp = mode === "sign-up";
  const title = signingUp ? en.auth.signUp : en.auth.signIn;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setPending(true);
    setMessage("");
    router.options.context.identity.reset();
    try {
      const auth = getAuthClient();
      const result = signingUp
        ? await auth.signUp.email({
            name: String(form.get("name")),
            email,
            password,
            callbackURL: `${window.location.origin}/sign-in?verified=1`,
          })
        : await auth.signIn.email({ email, password });
      if (result.error) {
        const { status, code } = result.error;
        setMessage(
          status === 429
            ? en.auth.throttled
            : code === "EMAIL_NOT_VERIFIED"
              ? en.auth.unverified
              : status >= 500
                ? en.auth.unavailable
                : signingUp
                  ? en.auth.invalidRegistration
                  : en.auth.invalidCredentials,
        );
        return;
      }
      broadcastIdentityChange();
      await router.navigate(
        signingUp ? { to: "/verify-email" } : { to: returnTo, replace: true },
      );
    } catch {
      setMessage(en.auth.unavailable);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="auth-panel" aria-labelledby="auth-title">
      <p className="eyebrow">{en.appName}</p>
      <h1 id="auth-title">{title}</h1>
      <p>{signingUp ? en.auth.signUpDescription : en.auth.signInDescription}</p>
      {verified && <p role="status">{en.auth.verified}</p>}
      <form onSubmit={(event) => void submit(event)}>
        <fieldset disabled={pending}>
          {signingUp && (
            <label>
              {en.auth.name}
              <input name="name" autoComplete="name" required maxLength={100} />
            </label>
          )}
          <label>
            {en.auth.email}
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            {en.auth.password}
            <input
              name="password"
              type="password"
              autoComplete={signingUp ? "new-password" : "current-password"}
              required
              minLength={8}
              maxLength={128}
            />
          </label>
          {message && <p role="alert">{message}</p>}
          <button type="submit">{pending ? en.auth.working : title}</button>
        </fieldset>
      </form>
      <div className="auth-links">
        {signingUp ? (
          <Link to="/sign-in">{en.auth.signIn}</Link>
        ) : (
          <Link to="/sign-up">{en.auth.signUp}</Link>
        )}
        <Link to="/sign-in-code" search={{ returnTo }}>
          {en.auth.otp.title}
        </Link>
        <Link to="/verify-email">{en.auth.resend}</Link>
        <Link to="/forgot-password">{en.auth.recovery.forgot}</Link>
      </div>
    </section>
  );
}
