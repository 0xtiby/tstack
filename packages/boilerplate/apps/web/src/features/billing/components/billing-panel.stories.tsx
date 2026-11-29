import { useEffect, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/tanstack-react';
import { BillingPanel } from './billing-panel';

function Fixture({
  variant,
}: {
  variant: 'empty' | 'active' | 'canceling' | 'past-due' | 'error';
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const previous = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, options?: RequestInit) => {
        const url = String(input);
        if (!url.startsWith('/api/billing/')) return previous(input, options);
        const data = url.includes('/catalog')
          ? {
              example: true,
              offers: [
                {
                  id: 'example-pro',
                  title: 'Example Pro',
                  description: 'Illustrative plan, not a commercial offer.',
                  features: ['Workspace access', 'Exports'],
                  prices: [
                    {
                      revisionId: 'example-pro-month-v1',
                      interval: 'month',
                      formattedAmount: '$19.00',
                      purchasable: false,
                    },
                    {
                      revisionId: 'example-pro-year-v1',
                      interval: 'year',
                      formattedAmount: '$190.00',
                      purchasable: false,
                    },
                  ],
                },
              ],
            }
          : url.includes('/orders')
            ? {
                page: url.includes('page=2') ? 2 : 1,
                maxPage: 2,
                items: [
                  {
                    id: 'offline-order',
                    createdAt: '2026-11-01',
                    status: 'paid',
                    formattedAmount: '$19.00',
                  },
                ],
              }
            : {
                subscriptions:
                  variant === 'empty'
                    ? []
                    : [
                        {
                          id: 'offline-subscription',
                          offerId: 'example-pro',
                          status:
                            variant === 'past-due' ? 'past_due' : 'active',
                          formattedAmount: '$19.00',
                          interval: 'month',
                          currentPeriodEnd: '2099-12-01T00:00:00Z',
                          cancelAtPeriodEnd: variant === 'canceling',
                          access: variant !== 'past-due',
                          entitlements: ['workspace', 'export'],
                        },
                      ],
              };
        return new Response(JSON.stringify(data), {
          status: variant === 'error' ? 503 : 200,
          headers: { 'content-type': 'application/json' },
        });
      },
      { preconnect: previous.preconnect },
    );
    setReady(true);
    return () => {
      globalThis.fetch = previous;
    };
  }, [variant]);
  return ready ? <BillingPanel /> : null;
}

const meta = {
  title: 'Billing/Subscription',
  component: BillingPanel,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof BillingPanel>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Empty: Story = { render: () => <Fixture variant="empty" /> };
export const Active: Story = { render: () => <Fixture variant="active" /> };
export const Canceling: Story = {
  render: () => <Fixture variant="canceling" />,
};
export const PastDue: Story = { render: () => <Fixture variant="past-due" /> };
export const Unavailable: Story = { render: () => <Fixture variant="error" /> };
