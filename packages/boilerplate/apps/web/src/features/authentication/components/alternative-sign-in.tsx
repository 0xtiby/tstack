import { lazy, Suspense, useState } from 'react';
import { authClient } from '../../../lib/auth-client';
import { Button } from '../../../components/ui/button';
import { messages } from '../../../i18n';

const WalletSignIn = lazy(() => import('./wallet-sign-in'));

export function AlternativeSignIn({ disabled }: { disabled: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function social(provider: 'github' | 'twitter') {
    if (disabled || pending) return;
    setPending(true);
    setError('');
    try {
      const result = await authClient.signIn.social({
        provider,
        callbackURL: `${window.location.origin}/account`,
        errorCallbackURL: `${window.location.origin}/login`,
      });
      if (result.error) setError(messages.auth.connectFailed);
    } catch {
      setError(messages.auth.networkFailed);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="auth-form mt-5 grid gap-4">
      {import.meta.env.VITE_AUTH_GITHUB === 'true' && (
        <Button
          variant="outline"
          disabled={disabled || pending}
          onClick={() => void social('github')}
        >
          {messages.auth.github}
        </Button>
      )}
      {import.meta.env.VITE_AUTH_TWITTER === 'true' && (
        <Button
          variant="outline"
          disabled={disabled || pending}
          onClick={() => void social('twitter')}
        >
          {messages.auth.twitter}
        </Button>
      )}
      {import.meta.env.VITE_WALLETCONNECT_PROJECT_ID && (
        <Suspense fallback={<p>{messages.auth.loadingWallet}</p>}>
          <WalletSignIn disabled={disabled || pending} />
        </Suspense>
      )}
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
    </div>
  );
}
