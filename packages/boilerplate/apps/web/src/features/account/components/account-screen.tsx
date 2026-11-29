import { useEffect, useState } from 'react';
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import type { UserEncoded } from '@tstack/sdk';
import { authClient } from '../../../lib/auth-client';
import { Button } from '../../../components/ui/button';
import { AccountSettings } from './account-settings';
import { BillingPanel } from '../../billing';
import { ThemeSelect } from '../../../components/theme-select';
import { messages } from '../../../i18n';

export function AccountScreen({ user }: { user: UserEncoded }) {
  const session = authClient.useSession();
  const navigate = useNavigate();
  const router = useRouter();
  const [checkedAt, setCheckedAt] = useState(Date.now);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const expiresAt = session.data?.session.expiresAt.getTime();
  const expired = expiresAt !== undefined && expiresAt <= checkedAt;

  useEffect(() => {
    if (expiresAt === undefined) return;
    const timer = setTimeout(
      () => {
        setCheckedAt(Date.now());
        void session.refetch();
      },
      Math.max(0, expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expiresAt, session.refetch]);

  useEffect(() => {
    if (!session.isPending && !session.data && !session.error)
      void router.invalidate();
  }, [session.isPending, session.data, session.error, router]);

  useEffect(() => {
    if (session.data && session.data.user.id !== user.id && !session.error)
      void router.invalidate();
  }, [session.data, session.error, user.id, router]);

  async function signOut() {
    setPending(true);
    setError('');
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(messages.account.signOutFailed);
        return;
      }
      await navigate({ to: '/login', replace: true });
    } catch {
      setError(messages.auth.networkFailed);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="workspace">
      <header className="topbar">
        <Link className="wordmark" to="/">
          tstack<span>/</span>
        </Link>
        <ThemeSelect />
        <span className="environment">{messages.account.label}</span>
      </header>
      <main>
        <p className="eyebrow">{messages.account.eyebrow}</p>
        {session.data?.user.id === user.id && !session.error && !expired ? (
          <>
            <h1>
              {user.name
                ? messages.account.welcome(user.name)
                : messages.account.welcomeFallback}
            </h1>
            <p className="intro">{user.email}</p>
            <BillingPanel key={`billing-${user.id}`} />
            <AccountSettings
              key={user.id}
              user={user}
              onChanged={async () => {
                await session.refetch();
                await router.invalidate();
              }}
              onDeleted={async () => {
                await session.refetch();
                await navigate({ to: '/login', replace: true });
              }}
            />
          </>
        ) : (
          <h1>{messages.account.verifying}</h1>
        )}
        <div className="status-card">
          <h3>{messages.account.access}</h3>
          <p>{messages.account.accessHint}</p>
          {(error || session.error) && (
            <p role="alert" className="auth-error">
              {error || messages.account.refreshFailed}
            </p>
          )}
          <Button disabled={pending} onClick={signOut}>
            {pending ? messages.account.signingOut : messages.account.signOut}
          </Button>
        </div>
      </main>
    </div>
  );
}
