import { Link, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { en } from "../../../i18n/en";
import {
  broadcastIdentityChange,
  getAuthClient,
  type safeReturnPath,
} from "../session";

export function OtpPage({
  returnTo,
}: {
  returnTo: ReturnType<typeof safeReturnPath>;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function sendCode(address: string) {
    setPending(true);
    setMessage("");
    try {
      const result = await getAuthClient().emailOtp.sendVerificationOtp({
        email: address,
        type: "sign-in",
      });
      if (result.error) {
        setMessage(
          result.error.status === 429
            ? en.auth.otp.throttled
            : en.auth.unavailable,
        );
        return;
      }
      setEmail(address);
      setCode("");
      setSent(true);
    } catch {
      setMessage(en.auth.unavailable);
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sent) {
      await sendCode(String(new FormData(event.currentTarget).get("email")));
      return;
    }
    setPending(true);
    setMessage("");
    router.options.context.identity.reset();
    try {
      const result = await getAuthClient().signIn.emailOtp({
        email,
        otp: code,
      });
      if (result.error) {
        setMessage(
          result.error.status === 429
            ? en.auth.throttled
            : result.error.status >= 500
              ? en.auth.unavailable
              : en.auth.otp.invalid,
        );
        return;
      }
      setCode("");
      broadcastIdentityChange();
      await router.navigate({ to: returnTo, replace: true });
    } catch {
      setMessage(en.auth.unavailable);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="auth-panel" aria-labelledby="otp-title">
      <p className="eyebrow">{en.appName}</p>
      <h1 id="otp-title">{en.auth.otp.title}</h1>
      <p>{en.auth.otp.description}</p>
      {sent && (
        <>
          <p role="status">{en.auth.otp.sent}</p>
          <p>{email}</p>
        </>
      )}
      <form onSubmit={(event) => void submit(event)}>
        <fieldset disabled={pending}>
          {sent ? (
            <label key="code">
              {en.auth.otp.code}
              <input
                name="otp"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                required
              />
            </label>
          ) : (
            <label key="email">
              {en.auth.email}
              <input
                name="email"
                type="email"
                autoComplete="email"
                defaultValue={email}
                required
              />
            </label>
          )}
          {message && <p role="alert">{message}</p>}
          <button type="submit">
            {pending
              ? en.auth.working
              : sent
                ? en.auth.otp.verify
                : en.auth.otp.send}
          </button>
          {sent && (
            <>
              <button type="button" onClick={() => void sendCode(email)}>
                {en.auth.otp.resend}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSent(false);
                  setCode("");
                  setMessage("");
                }}
              >
                {en.auth.otp.changeEmail}
              </button>
            </>
          )}
        </fieldset>
      </form>
      <div className="auth-links">
        <Link to="/sign-in" search={{ returnTo }}>
          {en.auth.otp.password}
        </Link>
      </div>
    </section>
  );
}
