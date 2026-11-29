import { expect, it } from 'vitest';
import { subscriptionView } from './billing.service.js';

const snapshot = {
  id: 'sub',
  offerId: 'pro',
  revisionId: 'pro-month-v1',
  status: 'active',
  amount: 1700,
  currency: 'eur',
  interval: 'month',
  currentPeriodEnd: '2026-12-01T00:00:00Z',
  cancelAtPeriodEnd: true,
  entitlements: ['export'],
  endedAt: null,
  currentPeriodStart: '2026-11-01T00:00:00Z',
};
it('keeps scheduled cancellation access only inside the paid period and suspends failed/ended contracts', () => {
  expect(
    subscriptionView(snapshot, Date.parse('2026-11-30T23:59:59.999Z'))
      .entitlements,
  ).toEqual(['export']);
  expect(
    subscriptionView(snapshot, Date.parse(snapshot.currentPeriodEnd)).access,
  ).toBe(false);
  for (const status of [
    'past_due',
    'unpaid',
    'canceled',
    'paused',
    'trialing',
    'unknown',
  ])
    expect(
      subscriptionView({ ...snapshot, status }, Date.parse('2026-11-15'))
        .access,
    ).toBe(false);
  expect(
    subscriptionView(
      { ...snapshot, endedAt: '2026-11-14T00:00:00Z' },
      Date.parse('2026-11-15'),
    ).access,
  ).toBe(false);
  expect(subscriptionView(snapshot, Date.parse('2026-10-31')).access).toBe(
    false,
  );
});
