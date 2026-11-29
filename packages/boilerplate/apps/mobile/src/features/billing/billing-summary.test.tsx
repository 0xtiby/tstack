import { act, render, screen } from '@testing-library/react-native';
import { billingState } from '@tstack/sdk';
import { BillingSummary } from './billing-summary';

jest.mock('../../lib/auth-client', () => ({
  getAuthClient: () => ({ getCookie: async () => 'native-session' }),
}));
jest.mock('@tstack/sdk', () => ({ billingState: jest.fn() }));

const previousApiUrl = process.env.EXPO_PUBLIC_API_URL;
afterEach(() => {
  jest.useRealTimers();
  if (previousApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = previousApiUrl;
});

it('shows the server plan read-only and removes its rights at exact period end', async () => {
  jest.useFakeTimers();
  process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
  jest.setSystemTime(new Date('2026-11-01T00:00:00Z'));
  jest.mocked(billingState).mockResolvedValue({
    entitlements: ['export'],
    subscriptions: [
      {
        id: 'old-contract',
        offerId: 'pro',
        revisionId: 'pro-v1',
        status: 'active',
        amount: 1700,
        currency: 'eur',
        formattedAmount: '€17.00',
        interval: 'month',
        currentPeriodEnd: '2026-11-01T00:00:01Z',
        cancelAtPeriodEnd: true,
        access: true,
        entitlements: ['export'],
      },
    ],
  });
  await render(<BillingSummary />);
  await act(async () => {});
  expect(screen.getByText('pro · active')).toBeTruthy();
  expect(screen.getByText('Current entitlements: export')).toBeTruthy();
  expect(screen.getAllByRole('button')).toHaveLength(1);
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(screen.getByText('Access suspended')).toBeTruthy();
  expect(screen.getByText('Current entitlements: none')).toBeTruthy();
});
