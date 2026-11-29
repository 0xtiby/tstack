import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  ConnectButton,
  getDefaultConfig,
  RainbowKitProvider,
  darkTheme,
  lightTheme,
} from '@rainbow-me/rainbowkit';
import { WagmiProvider, useAccount, useSignMessage } from 'wagmi';
import { mainnet, polygon, optimism, arbitrum, base } from 'wagmi/chains';
import { SiweMessage } from 'siwe';
import { authClient } from '../../../lib/auth-client';
import { Button } from '../../../components/ui/button';
import { useThemeMode } from '../../../components/theme-select';
import '@rainbow-me/rainbowkit/styles.css';
import { messages } from '../../../i18n';

export default function WalletSignIn({ disabled }: { disabled: boolean }) {
  const mode = useThemeMode();
  const [config] = useState(() =>
    getDefaultConfig({
      appName: 'TStack',
      projectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID!,
      chains: [mainnet, polygon, optimism, arbitrum, base],
      ssr: true,
    }),
  );
  return (
    <WagmiProvider config={config}>
      <RainbowKitProvider theme={mode === 'dark' ? darkTheme() : lightTheme()}>
        <WalletButton disabled={disabled} />
      </RainbowKitProvider>
    </WagmiProvider>
  );
}

function WalletButton({ disabled }: { disabled: boolean }) {
  const { address, chain } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function signIn() {
    if (!address || !chain || pending || disabled) return;
    setPending(true);
    setError('');
    try {
      const nonce = await authClient.siwe.nonce({});
      if (nonce.error) throw new Error('Unable to request a nonce.');
      const issuedAt = new Date();
      const message = new SiweMessage({
        domain: window.location.host,
        uri: window.location.origin,
        address,
        statement: 'Sign in with Ethereum to TStack',
        version: '1',
        chainId: chain.id,
        nonce: nonce.data.nonce,
        issuedAt: issuedAt.toISOString(),
        expirationTime: new Date(issuedAt.getTime() + 600_000).toISOString(),
      }).prepareMessage();
      const signature = await signMessageAsync({ message });
      const result = await authClient.siwe.verify({ message, signature });
      if (result.error) throw new Error('Unable to verify the signature.');
      await authClient.getSession({ query: { disableCookieCache: true } });
      await navigate({ to: '/account' });
    } catch {
      setError(messages.auth.walletFailed);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <ConnectButton.Custom>
        {({
          account,
          chain: connectedChain,
          openChainModal,
          openConnectModal,
          mounted,
        }) => (
          <Button
            variant="outline"
            className="w-full"
            disabled={!mounted || disabled || pending}
            onClick={
              !account
                ? openConnectModal
                : connectedChain?.unsupported
                  ? openChainModal
                  : () => void signIn()
            }
          >
            {pending
              ? messages.auth.waitingWallet
              : !account
                ? messages.auth.connectWallet
                : connectedChain?.unsupported
                  ? messages.auth.switchNetwork
                  : messages.auth.ethereum}
          </Button>
        )}
      </ConnectButton.Custom>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
    </>
  );
}
