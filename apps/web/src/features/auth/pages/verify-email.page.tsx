import { Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { en } from "../../../i18n/en";
import { getAuthClient } from "../session";

export function VerifyEmailPage() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    setPending(true);
    setMessage("");
    setFailed(false);
    try {
      const { error } = await getAuthClient().sendVerificationEmail({
        email,
        callbackURL: `${window.location.origin}/sign-in?verified=1`,
      });
      if (error) {
        setFailed(true);
        setMessage(
          error.status === 429 ? en.auth.throttled : en.auth.unavailable,
        );
      } else setMessage(en.auth.sent);
    } catch {
      setFailed(true);
      setMessage(en.auth.unavailable);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="auth-panel">
      <p className="eyebrow">{en.appName}</p>
      <h1>{en.auth.verifyHeading}</h1>
      <p>{en.auth.verifyDescription}</p>
      <form onSubmit={(event) => void submit(event)}>
        <fieldset disabled={pending}>
          <label>
            {en.auth.email}
            <input type="email" name="email" autoComplete="email" required />
          </label>
          <button type="submit">
            {pending ? en.auth.working : en.auth.resend}
          </button>
        </fieldset>
      </form>
      {message && <p role={failed ? "alert" : "status"}>{message}</p>}
      <Link to="/sign-in">{en.auth.signIn}</Link>
    </section>
  );
}
