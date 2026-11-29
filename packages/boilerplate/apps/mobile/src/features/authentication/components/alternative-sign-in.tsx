import { lazy, Suspense, useState } from 'react';
import { View } from 'react-native';
import { Button, Text } from '../../../components/themed-controls';
import { getAuthClient } from '../../../lib/auth-client';
import { messages } from '../../../i18n';

const WalletSignIn = lazy(() => import('./wallet-sign-in'));

export function AlternativeSignIn({
  disabled,
  onAuthenticated,
}: {
  disabled: boolean;
  onAuthenticated: () => Promise<unknown>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const walletEnabled = !!process.env.EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID;
  let walletConfigured = false;
  try {
    const url = new URL(process.env.EXPO_PUBLIC_WEB_URL ?? '');
    walletConfigured =
      ['https:', 'http:'].includes(url.protocol) &&
      url.origin === process.env.EXPO_PUBLIC_WEB_URL;
  } catch {
    /* Missing/invalid public configuration must not crash login. */
  }
  async function social(provider: 'github' | 'twitter') {
    if (disabled || pending) return;
    setPending(true);
    setError('');
    try {
      // The official Expo plugin owns PKCE/state, system browser and cookie
      // exchange. This is not a hand-written deep-link token protocol.
      const result = await getAuthClient().signIn.social({
        provider,
        callbackURL: 'tstack://',
        errorCallbackURL: 'tstack://',
      });
      if (result.error) setError(messages.auth.providerFailed);
      else await onAuthenticated();
    } catch {
      setError(messages.auth.cancelled);
    } finally {
      setPending(false);
    }
  }
  return (
    <View style={{ gap: 14 }}>
      {process.env.EXPO_PUBLIC_AUTH_GITHUB === 'true' && (
        <Button
          title={messages.auth.github}
          disabled={disabled || pending}
          onPress={() => void social('github')}
        />
      )}
      {process.env.EXPO_PUBLIC_AUTH_TWITTER === 'true' && (
        <Button
          title={messages.auth.twitter}
          disabled={disabled || pending}
          onPress={() => void social('twitter')}
        />
      )}
      {walletEnabled &&
        (walletConfigured ? (
          <Suspense fallback={<Text>{messages.auth.loadingWallet}</Text>}>
            <WalletSignIn
              disabled={disabled || pending}
              onAuthenticated={onAuthenticated}
            />
          </Suspense>
        ) : (
          <Text accessibilityRole="alert">
            {messages.auth.walletUnavailable}
          </Text>
        ))}
      {!!error && <Text accessibilityRole="alert">{error}</Text>}
    </View>
  );
}
