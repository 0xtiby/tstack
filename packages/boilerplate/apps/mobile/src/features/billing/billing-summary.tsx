import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { Button, Text } from '../../components/themed-controls';
import { billingState } from '@tstack/sdk';
import { getAuthClient } from '../../lib/auth-client';
import { getApiUrl } from '../../lib/api-config';
import { messages } from '../../i18n';

export function BillingSummary() {
  const [state, setState] =
    useState<Awaited<ReturnType<typeof billingState>>>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [checkedAt, setCheckedAt] = useState(Date.now);
  useEffect(() => {
    let active = true;
    let generation = 0;
    async function refresh() {
      const request = ++generation;
      try {
        const cookie = await getAuthClient().getCookie();
        const result = await billingState({
          baseUrl: getApiUrl(),
          credentials: 'omit',
          headers: { Cookie: cookie },
        });
        if (active && request === generation) {
          setState(result);
          setError('');
          setCheckedAt(Date.now());
        }
      } catch {
        if (active && request === generation) {
          setState(undefined);
          setError(messages.billing.verifyFailed);
        }
      }
    }
    void refresh();
    const timer = setInterval(() => {
      setCheckedAt(Date.now());
      void refresh();
    }, 30_000);
    const listener = AppState.addEventListener('change', (value) => {
      if (value === 'active') void refresh();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [retry]);
  useEffect(() => {
    const end = Math.min(
      ...(state?.subscriptions
        .filter((item) => item.access)
        .map((item) => Date.parse(item.currentPeriodEnd))
        .filter((time) => time > checkedAt) ?? []),
    );
    if (!Number.isFinite(end)) return;
    const timer = setTimeout(
      () => setCheckedAt(Date.now()),
      Math.min(end - Date.now(), 2_147_483_647),
    );
    return () => clearTimeout(timer);
  }, [state, checkedAt]);
  const subscriptions = state?.subscriptions;
  const rights = [
    ...new Set(
      subscriptions
        ?.filter(
          (item) =>
            item.access && Date.parse(item.currentPeriodEnd) > checkedAt,
        )
        .flatMap((item) => item.entitlements),
    ),
  ];
  return (
    <View style={{ gap: 12, paddingVertical: 20 }}>
      <Text
        accessibilityRole="header"
        style={{ fontSize: 22, fontWeight: '600' }}
      >
        {messages.billing.heading}
      </Text>
      {error && <Text accessibilityRole="alert">{error}</Text>}
      {!state && !error && <Text>{messages.billing.loading}</Text>}
      {subscriptions && !subscriptions.length && (
        <Text>{messages.billing.empty}</Text>
      )}
      {subscriptions?.map((item) => (
        <View key={item.id}>
          <Text>
            {item.offerId ?? messages.billing.unknown} · {item.status}
          </Text>
          <Text>
            {item.cancelAtPeriodEnd
              ? messages.billing.scheduledEnd
              : messages.billing.periodEnd}
            : {new Date(item.currentPeriodEnd).toLocaleString()}
          </Text>
          <Text>
            {item.access && Date.parse(item.currentPeriodEnd) > checkedAt
              ? messages.billing.active
              : messages.billing.suspended}
          </Text>
        </View>
      ))}
      {state && (
        <Text>
          {messages.billing.entitlements}{' '}
          {rights.join(', ') || messages.billing.none}
        </Text>
      )}
      <Button
        title={messages.billing.refresh}
        onPress={() => setRetry((value) => value + 1)}
      />
    </View>
  );
}
