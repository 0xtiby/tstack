import { Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { en } from "../../../i18n/en";
import type { Identity } from "../identity";
import { broadcastIdentityChange, getAuthClient } from "../session";

export function AccountError() {
  const router = useRouter();
  return (
    <section className="auth-panel" role="alert">
      <h1>{en.error.heading}</h1>
      <p>{en.auth.unavailable}</p>
      <button type="button" onClick={() => void router.invalidate()}>
        {en.error.retry}
      </button>
    </section>
  );
}

export function AccountPage({ user }: { user: Identity }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    router.options.context.identity.adopt(user);
  }, [router, user]);
  async function signOut() {
    setPending(true);
    setMessage("");
    router.options.context.identity.reset();
    try {
      const { error } = await getAuthClient().signOut();
      if (error) throw new Error();
      broadcastIdentityChange();
      await router.navigate({ to: "/sign-in", replace: true });
    } catch {
      setMessage(en.auth.unavailable);
      setPending(false);
    }
  }
  return (
    <section className="auth-panel">
      <p className="eyebrow">{en.appName}</p>
      <h1>{en.auth.accountHeading}</h1>
      {pending ? (
        <p role="status">{en.auth.working}</p>
      ) : (
        <>
          <p>{en.auth.accountDescription}</p>
          <dl className="identity-card">
            <dt>{en.auth.name}</dt>
            <dd>{user.name}</dd>
            <dt>{en.auth.emailStatus}</dt>
            <dd>{user.email}</dd>
          </dl>
        </>
      )}
      {message && <p role="alert">{message}</p>}
      <p>
        <Link to="/sessions">{en.sessions.heading}</Link>
      </p>
      <p>
        <Link to="/account-security">{en.auth.recovery.security}</Link>
      </p>
      {!pending && (
        <p>
          <Link to="/organizations">{en.organizations.manage}</Link>
        </p>
      )}
      <button type="button" disabled={pending} onClick={() => void signOut()}>
        {en.auth.signOut}
      </button>
    </section>
  );
}
