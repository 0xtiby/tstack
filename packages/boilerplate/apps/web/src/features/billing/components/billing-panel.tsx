import { useEffect, useState } from 'react';
import {
  billingCatalog,
  billingCheckout,
  billingOrders,
  billingPortal,
  billingState,
} from '@tstack/sdk';
import { Button } from '../../../components/ui/button';
import './billing-panel.css';
import { messages } from '../../../i18n';

type State = Awaited<ReturnType<typeof billingState>>;
type Catalog = Awaited<ReturnType<typeof billingCatalog>>;
type Orders = Awaited<ReturnType<typeof billingOrders>>;

export function BillingPanel() {
  const [state, setState] = useState<State>();
  const [catalog, setCatalog] = useState<Catalog>();
  const [orders, setOrders] = useState<Orders>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [retry, setRetry] = useState(0);
  const [checkedAt, setCheckedAt] = useState(Date.now);

  useEffect(() => {
    let active = true;
    let generation = 0;
    async function refresh() {
      const request = ++generation;
      try {
        const [nextState, nextCatalog] = await Promise.all([
          billingState(),
          billingCatalog(),
        ]);
        if (active && request === generation) {
          setState(nextState);
          setCatalog(nextCatalog);
          setError('');
          setCheckedAt(Date.now());
        }
      } catch {
        if (active && request === generation) {
          setState(undefined);
          setCatalog(undefined);
          setOrders(undefined);
          setError(messages.billing.verifyFailed);
        }
      }
    }
    void refresh();
    const timer = setInterval(() => {
      setCheckedAt(Date.now());
      void refresh();
    }, 30_000);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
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

  async function openLink(revisionId?: string) {
    setPending(true);
    setError('');
    try {
      const result = revisionId
        ? await billingCheckout({ revisionId })
        : await billingPortal();
      window.location.assign(result.url);
    } catch {
      setError(messages.billing.openFailed);
    } finally {
      setPending(false);
    }
  }
  async function loadOrders(page: number) {
    setPending(true);
    setError('');
    setOrders(undefined);
    try {
      setOrders(await billingOrders({ page: String(page) }));
    } catch {
      setError(messages.billing.historyFailed);
    } finally {
      setPending(false);
    }
  }
  const activeEntitlements = [
    ...new Set(
      state?.subscriptions
        .filter(
          (item) =>
            item.access && Date.parse(item.currentPeriodEnd) > checkedAt,
        )
        .flatMap((item) => item.entitlements),
    ),
  ];

  return (
    <section className="billing-panel" aria-labelledby="billing-heading">
      <h2 id="billing-heading">{messages.billing.heading}</h2>
      <p>{messages.billing.checkoutHint}</p>
      {error && <p role="alert">{error}</p>}
      <Button onClick={() => setRetry((value) => value + 1)} disabled={pending}>
        {messages.billing.refresh}
      </Button>
      {!state && !error && <p role="status">{messages.billing.loading}</p>}
      {state && (
        <>
          {!state.subscriptions.length && <p>{messages.billing.empty}</p>}
          {state.subscriptions.map((subscription) => (
            <article key={subscription.id}>
              <h3>{subscription.offerId ?? messages.billing.unknown}</h3>
              <p>
                {subscription.status} · {subscription.formattedAmount} /{' '}
                {subscription.interval}
              </p>
              <p>
                {subscription.cancelAtPeriodEnd
                  ? messages.billing.scheduledEnd
                  : messages.billing.periodEnd}
                : {new Date(subscription.currentPeriodEnd).toLocaleString()}
              </p>
              <p>
                {subscription.access &&
                Date.parse(subscription.currentPeriodEnd) > checkedAt
                  ? messages.billing.active
                  : messages.billing.suspended}
              </p>
            </article>
          ))}
          <p>
            {messages.billing.entitlements}{' '}
            {activeEntitlements.join(', ') || messages.billing.none}
          </p>
          <p>{messages.billing.paymentHint}</p>
          <div className="billing-actions">
            <Button disabled={pending} onClick={() => void openLink()}>
              {messages.billing.manage}
            </Button>
            <Button disabled={pending} onClick={() => void loadOrders(1)}>
              {messages.billing.history}
            </Button>
          </div>
        </>
      )}
      {catalog && (
        <div className="billing-plans">
          {catalog.example && <p>{messages.billing.example}</p>}
          {catalog.offers.map((offer) => (
            <article key={offer.id}>
              <h3>{offer.title}</h3>
              <p>{offer.description}</p>
              <ul>
                {offer.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              {offer.prices.map((price) => (
                <div className="billing-price" key={price.revisionId}>
                  <span>
                    {price.formattedAmount} / {price.interval}
                  </span>
                  <Button
                    disabled={pending || !price.purchasable}
                    onClick={() => void openLink(price.revisionId)}
                  >
                    {price.interval === 'year'
                      ? messages.billing.annual
                      : messages.billing.monthly}
                  </Button>
                </div>
              ))}
            </article>
          ))}
        </div>
      )}
      {orders && (
        <section aria-label={messages.billing.history}>
          <h3>{messages.billing.history}</h3>
          {!orders.items.length && <p>{messages.billing.noOrders}</p>}
          <ul>
            {orders.items.map((order) => (
              <li key={order.id}>
                {new Date(order.createdAt).toLocaleDateString()} ·{' '}
                {order.status} · {order.formattedAmount}
              </li>
            ))}
          </ul>
          <div className="billing-actions">
            <Button
              disabled={pending || orders.page <= 1}
              onClick={() => void loadOrders(orders.page - 1)}
            >
              {messages.billing.previous}
            </Button>
            <span>
              {messages.billing.page(orders.page, Math.max(orders.maxPage, 1))}
            </span>
            <Button
              disabled={pending || orders.page >= orders.maxPage}
              onClick={() => void loadOrders(orders.page + 1)}
            >
              {messages.billing.next}
            </Button>
          </div>
        </section>
      )}
    </section>
  );
}
