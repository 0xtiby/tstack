import '@walletconnect/react-native-compat';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Text } from '../../../components/themed-controls';
import { useTheme } from '../../../lib/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppKit,
  AppKitProvider,
  createAppKit,
  useAppKit,
  useAppKitTheme,
  type Storage,
} from '@reown/appkit-react-native';
import { WagmiAdapter } from '@reown/appkit-wagmi-react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider, useAccount, useSignMessage } from 'wagmi';
import { mainnet, polygon, optimism, arbitrum, base } from 'wagmi/chains';
import { SiweMessage } from 'siwe';
import { getAuthClient } from '../../../lib/auth-client';
import { messages } from '../../../i18n';

// AppKit preferences/connections only. Better Auth credentials stay exclusively
// in the official Expo client's SecureStore, never in this storage.
const storage: Storage = {
  getKeys: async () =>
    (await AsyncStorage.getAllKeys()).filter(
      (key) =>
        key.startsWith('@appkit/') || key === 'WALLETCONNECT_DEEPLINK_CHOICE',
    ),
  getEntries: async <T,>() => {
    const keys = await storage.getKeys();
    const entries = await AsyncStorage.multiGet(keys);
    return entries
      .filter((entry) => entry[1] !== null)
      .map(([key, value]) => [key, JSON.parse(value!) as T]);
  },
  getItem: async <T,>(key: string) => {
    const value = await AsyncStorage.getItem(key);
    return value === null ? undefined : (JSON.parse(value) as T);
  },
  setItem: async (key, value) =>
    AsyncStorage.setItem(key, JSON.stringify(value)),
  removeItem: async (key) => AsyncStorage.removeItem(key),
};

export default function WalletSignIn(props: {
  disabled: boolean;
  onAuthenticated: () => Promise<unknown>;
}) {
  const [setup] = useState(() => {
    const projectId = process.env.EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID!;
    const networks = [mainnet, polygon, optimism, arbitrum, base] as const;
    const adapter = new WagmiAdapter({ projectId, networks });
    const appKit = createAppKit({
      projectId,
      adapters: [adapter],
      networks: [...networks],
      storage,
      enableAnalytics: false,
      // Only connect a wallet. AppKit's default social/email and trading
      // features must not introduce a second authentication product.
      features: { socials: false, swaps: false, onramp: false },
      metadata: {
        name: 'TStack',
        description: 'TStack account access',
        url: process.env.EXPO_PUBLIC_WEB_URL!,
        icons: [],
        redirect: { native: 'tstack://' },
      },
    });
    return { adapter, appKit, queryClient: new QueryClient() };
  });
  return (
    <WagmiProvider config={setup.adapter.wagmiConfig}>
      <QueryClientProvider client={setup.queryClient}>
        <AppKitProvider instance={setup.appKit}>
          <WalletButton {...props} />
          <AppKit />
        </AppKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

function WalletButton({
  disabled,
  onAuthenticated,
}: {
  disabled: boolean;
  onAuthenticated: () => Promise<unknown>;
}) {
  const { mode } = useTheme();
  const { setThemeMode } = useAppKitTheme();
  useEffect(() => {
    setThemeMode(mode);
  }, [mode, setThemeMode]);
  const { open } = useAppKit();
  const { address, chain } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const supported = chain && [1, 137, 10, 42161, 8453].includes(chain.id);
  async function signIn() {
    if (!address || !chain || !supported || pending || disabled) return;
    setPending(true);
    setError('');
    try {
      const origin = new URL(process.env.EXPO_PUBLIC_WEB_URL!).origin;
      const auth = getAuthClient();
      const nonce = await auth.siwe.nonce({});
      if (nonce.error) throw new Error('Nonce unavailable');
      const issuedAt = new Date();
      const message = new SiweMessage({
        domain: new URL(origin).host,
        uri: origin,
        address,
        statement: 'Sign in with Ethereum to TStack',
        version: '1',
        chainId: chain.id,
        nonce: nonce.data.nonce,
        issuedAt: issuedAt.toISOString(),
        expirationTime: new Date(issuedAt.getTime() + 600_000).toISOString(),
      }).prepareMessage();
      const signature = await signMessageAsync({ message });
      const result = await auth.siwe.verify({ message, signature });
      if (result.error) throw new Error('Signature rejected');
      await onAuthenticated();
    } catch {
      setError(messages.auth.walletFailed);
    } finally {
      setPending(false);
    }
  }
  return (
    <View style={{ gap: 14 }}>
      <Button
        title={
          pending
            ? messages.auth.waitingWallet
            : !address
              ? messages.auth.connectWallet
              : !supported
                ? messages.auth.switchNetwork
                : messages.auth.ethereum
        }
        disabled={disabled || pending}
        onPress={
          !address
            ? () => void open()
            : !supported
              ? () => void open({ view: 'Networks' })
              : () => void signIn()
        }
      />
      {!!error && <Text accessibilityRole="alert">{error}</Text>}
    </View>
  );
}
