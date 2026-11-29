import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BillingPanel } from './billing-panel';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('expires displayed rights at the period boundary and hides state when refresh fails', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-01T00:00:00Z'));
  let failed = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (url: string) =>
        new Response(
          JSON.stringify(
            url.endsWith('/catalog')
              ? { example: true, offers: [] }
              : {
                  subscriptions: [
                    {
                      id: 'old-contract',
                      offerId: 'pro',
                      status: 'active',
                      formattedAmount: '€17.00',
                      interval: 'month',
                      currentPeriodEnd: '2026-11-01T00:00:01Z',
                      cancelAtPeriodEnd: true,
                      access: true,
                      entitlements: ['export'],
                    },
                  ],
                },
          ),
          {
            status: failed ? 503 : 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
    ),
  );
  render(<BillingPanel />);
  await act(async () => {});
  expect(screen.getByText('Current entitlements: export')).toBeInTheDocument();
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(screen.getByText('Current entitlements: none')).toBeInTheDocument();
  expect(screen.getByText('Access suspended')).toBeInTheDocument();
  failed = true;
  fireEvent.click(screen.getByRole('button', { name: 'Refresh billing' }));
  await act(async () => {});
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Unable to verify billing',
  );
  expect(screen.queryByText('pro')).not.toBeInTheDocument();
});

it('requests subsequent history pages without carrying a customer identity', async () => {
  const requests: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      requests.push(url);
      const data = url.includes('/orders')
        ? { page: url.includes('page=2') ? 2 : 1, maxPage: 2, items: [] }
        : url.endsWith('/catalog')
          ? { example: true, offers: [] }
          : { subscriptions: [], entitlements: [] };
      return new Response(JSON.stringify(data), {
        headers: { 'content-type': 'application/json' },
      });
    }),
  );
  render(<BillingPanel />);
  fireEvent.click(
    await screen.findByRole('button', { name: 'Billing history' }),
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Next page' }));
  expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
  expect(requests.at(-1)).toBe('/api/billing/orders?page=2');
});
