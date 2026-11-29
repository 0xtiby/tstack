import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Miniflare, Response as WorkerResponse } from 'miniflare';
import { applyMigrations } from '@alchemy.run/better-auth/Migrate';
import { RuntimeContext } from 'alchemy';
import { Effect } from 'effect';
import { expect, it } from 'vitest';
import { SiweMessage } from 'siwe';
import { privateKeyToAccount } from 'viem/accounts';
import { createHmac } from 'node:crypto';
import { billingFixture } from './fixtures/billing.js';
import { authOptions } from '../src/lib/auth.js';

const execute = promisify(execFile);
const origin = 'http://localhost:3000';
const secret = 'd1-test-secret-not-for-production-29385';

it('serves authenticated Effect routes in workerd using real D1 and the Expo plugin', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-d1-'));
  let runtime: Miniflare | undefined;
  const mailbox: Array<{
    to: string;
    subject: string;
    text: string;
    html: string;
  }> = [];
  let deliveryUnavailable = false;
  let providerUnavailable = false;
  let providerSubscription: Record<string, unknown> = {};
  let providerSubscriptionPages: Array<Array<Record<string, unknown>>> = [[]];
  const providerRequests: Array<{
    path: string;
    body: Record<string, unknown> | null;
  }> = [];
  try {
    const bundle = join(directory, 'worker.mjs');
    await execute('bun', [
      'build',
      'tests/fixtures/d1-worker.ts',
      '--target=browser',
      '--conditions=worker',
      '--define',
      'globalThis.__ALCHEMY_RUNTIME__=true',
      '--external',
      'node:*',
      '--external',
      'cloudflare:*',
      '--outfile',
      bundle,
    ]);
    runtime = new Miniflare({
      workers: [
        {
          dev: {
            outboundService: {
              type: 'fetcher',
              async handler(request) {
                const url = new URL(request.url);
                if (url.hostname === 'sandbox-api.polar.sh') {
                  if (providerUnavailable)
                    return new WorkerResponse('Unavailable', { status: 503 });
                  const body =
                    request.method === 'POST'
                      ? ((await request.json()) as Record<string, unknown>)
                      : null;
                  providerRequests.push({
                    path: `${url.pathname}${url.search}`,
                    body,
                  });
                  const json = (data: unknown) =>
                    new WorkerResponse(JSON.stringify(data), {
                      headers: { 'content-type': 'application/json' },
                    });
                  if (url.pathname === '/v1/subscriptions/') {
                    const page = Number(url.searchParams.get('page') ?? 1);
                    return json({
                      items: providerSubscriptionPages[page - 1] ?? [],
                      pagination: {
                        total_count: providerSubscriptionPages.flat().length,
                        max_page: providerSubscriptionPages.length,
                      },
                    });
                  }
                  if (url.pathname.startsWith('/v1/subscriptions/'))
                    return json(providerSubscription);
                  if (url.pathname.startsWith('/v1/products/'))
                    return json({
                      id: 'fixture-product-2',
                      is_archived: false,
                      recurring_interval: 'month',
                      recurring_interval_count: 1,
                      prices: [
                        {
                          id: 'fixture-price-2',
                          amount_type: 'fixed',
                          price_amount: 2900,
                          price_currency: 'usd',
                        },
                      ],
                    });
                  if (url.pathname === '/v1/checkouts/')
                    return json({
                      url: 'https://sandbox.polar.sh/checkout/offline-fixture',
                    });
                  if (url.pathname === '/v1/customer-sessions/')
                    return json({
                      customer_portal_url:
                        'https://sandbox.polar.sh/portal/offline-fixture',
                    });
                  if (url.pathname === '/v1/orders/')
                    return json({
                      items: [
                        {
                          id: 'order-fixture',
                          created_at: '2026-11-01T00:00:00Z',
                          status: 'paid',
                          total_amount: 1900,
                          currency: 'usd',
                        },
                      ],
                      pagination: { total_count: 11, max_page: 2 },
                    });
                  throw new Error(
                    `Unexpected offline provider request: ${url.pathname}`,
                  );
                }
                expect(request.url).toBe('https://mailbox.example.test/');
                if (deliveryUnavailable)
                  return new WorkerResponse('Unavailable', { status: 503 });
                mailbox.push(
                  (await request.json()) as (typeof mailbox)[number],
                );
                return new WorkerResponse('Accepted');
              },
            },
          },
          config: {
            name: 'api',
            compatibilityDate: '2026-10-26',
            compatibilityFlags: ['nodejs_compat'],
            manifest: {
              mainModule: 'worker.mjs',
              modules: {
                'worker.mjs': {
                  type: 'esm',
                  contents: await readFile(bundle, 'utf8'),
                },
              },
            },
            env: {
              DB: { type: 'd1', id: 'local-test-database' },
              AVATARS: { type: 'r2', name: 'local-test-avatars' },
            },
          },
        },
      ],
    });
    const database = await runtime.getD1Database('DB');
    await database.exec(await readFile('migrations/0001_metadata.sql', 'utf8'));
    // D1 exec accepts one statement per line; the canonical SQL is multiline.
    for (const statement of (
      await readFile('migrations/0002_billing.sql', 'utf8')
    )
      .split(';')
      .filter((item) => item.trim()))
      await database.prepare(statement).run();
    const migrate = applyMigrations(
      {
        identity: { databaseId: 'local-test-database' },
        connect: Effect.succeed(Effect.succeed(database)),
      },
      {
        ...authOptions({ secret, baseURL: origin, webOrigin: origin }),
        secret,
      },
    ).pipe(Effect.provide(RuntimeContext.phantom));
    expect((await Effect.runPromise(migrate)).tablesCreated).toBeGreaterThan(0);
    expect(await Effect.runPromise(migrate)).toEqual({
      tablesCreated: 0,
      tablesAltered: 0,
      indexesCreated: 0,
    });
    const call = (
      path: string,
      options?: {
        method?: string;
        headers?: Record<string, string>;
        body?: string | Uint8Array<ArrayBuffer> | ReadableStream<Uint8Array>;
      },
    ) =>
      runtime!.dispatchFetch(`${origin}${path}`, {
        ...options,
        ...(options?.body instanceof ReadableStream
          ? { duplex: 'half' as const }
          : {}),
      });
    expect((await call('/me')).status).toBe(401);
    expect(await (await call('/health')).json()).toEqual({
      status: 'ok',
      storage: 'sqlite',
    });
    const signup = await call('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'd1@example.test',
        password: 'A-long-d1-password-57!',
        name: 'D1 User',
      }),
    });
    expect(signup.status).toBe(200);
    expect(signup.headers.getSetCookie()).toEqual([]);
    const verificationCode = mailbox[0]!.text.match(/\b\d{6}\b/)![0];
    expect(mailbox[0]!.subject).toBe('Verify your email address');
    expect(mailbox[0]!.html).toContain(verificationCode);
    expect(mailbox[0]!.html).toContain(
      'Use this code to verify your email address.',
    );
    expect(
      (
        await call('/api/auth/email-otp/verify-email', {
          method: 'POST',
          headers: { origin, 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'd1@example.test',
            otp: verificationCode,
          }),
        })
      ).status,
    ).toBe(200);
    mailbox.length = 0;
    const webSignIn = await call('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'd1@example.test',
        password: 'A-long-d1-password-57!',
      }),
    });
    const cookie = webSignIn.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    expect(cookie).not.toBe('');
    const profile = await call('/me', { headers: { cookie } });
    expect(profile.status).toBe(200);
    expect(await profile.json()).toMatchObject({
      email: 'd1@example.test',
      name: 'D1 User',
    });
    expect(profile.headers.getSetCookie()).toEqual([]);
    const userId = (
      (await (await call('/me', { headers: { cookie } })).json()) as {
        id: string;
      }
    ).id;
    const billingGet = (path: string, sessionCookie = cookie) =>
      call(path, { headers: { cookie: sessionCookie } });
    const billingPost = (
      path: string,
      body: unknown = {},
      requestOrigin = origin,
    ) =>
      call(path, {
        method: 'POST',
        headers: {
          cookie,
          origin: requestOrigin,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    expect((await call('/billing/subscriptions')).status).toBe(401);
    expect(await (await billingGet('/billing/subscriptions')).json()).toEqual({
      subscriptions: [],
      entitlements: [],
    });
    expect((await billingGet('/billing/entitlements/export')).status).toBe(403);
    expect(
      (
        await billingPost('/billing/checkout', {
          revisionId: 'fixture-price-0',
          amount: 1,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await billingPost(
          '/billing/checkout',
          { revisionId: 'example-pro-month-v2' },
          'https://attacker.example',
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await billingPost('/billing/checkout', {
          revisionId: 'example-pro-month-v1',
        })
      ).status,
    ).toBe(400);
    const checkout = await billingPost('/billing/checkout', {
      revisionId: 'example-pro-month-v2',
      external_customer_id: 'victim',
      amount: 1,
    });
    expect(checkout.status).toBe(200);
    expect(providerRequests.at(-1)?.body).toMatchObject({
      external_customer_id: userId,
      customer_email: 'd1@example.test',
      products: ['fixture-product-2'],
      allow_trial: false,
      allow_discount_codes: false,
      success_url: `${origin}/account`,
    });
    expect(providerRequests.at(-1)?.body).not.toHaveProperty('amount');
    // Neither creating a checkout nor revisiting its return URL grants access.
    expect((await billingGet('/billing/entitlements/export')).status).toBe(403);
    expect((await billingPost('/billing/portal')).status).toBe(200);
    expect(providerRequests.at(-1)?.body).toEqual({
      external_customer_id: userId,
      return_url: `${origin}/account`,
    });
    expect((await billingGet('/billing/orders?page=0')).status).toBe(400);
    expect(
      await (
        await billingGet('/billing/orders?page=2&external_customer_id=victim')
      ).json(),
    ).toMatchObject({
      page: 2,
      maxPage: 2,
      items: [{ id: 'order-fixture', amount: 1900 }],
    });
    expect(providerRequests.at(-1)?.path).toContain(
      `external_customer_id=${userId}`,
    );
    expect(providerRequests.at(-1)?.path).toContain('page=2');
    providerSubscription = {
      id: 'subscription-fixture',
      created_at: '2026-01-01T00:00:00Z',
      modified_at: '2026-11-01T00:00:00Z',
      customer: { external_id: userId },
      customer_id: 'customer-fixture',
      product_id: 'fixture-product-0',
      prices: [{ id: 'fixture-price-0' }],
      amount: 1900,
      currency: 'usd',
      recurring_interval: 'month',
      recurring_interval_count: 1,
      status: 'active',
      current_period_start: new Date(Date.now() - 86400000).toISOString(),
      current_period_end: new Date(Date.now() + 86400000).toISOString(),
      cancel_at_period_end: true,
      ended_at: null,
    };
    const webhook = (
      type = 'subscription.updated',
      signature = true,
      timestamp = Math.floor(Date.now() / 1000),
    ) => {
      const body = JSON.stringify({
        type,
        timestamp: new Date().toISOString(),
        api_version: '2026-10',
        data: { id: providerSubscription.id, status: 'active' },
      });
      const id = 'event-fixture';
      return call('/billing/webhooks', {
        method: 'POST',
        body,
        headers: {
          'content-type': 'application/json',
          'webhook-id': id,
          'webhook-timestamp': String(timestamp),
          'webhook-signature': `v1,${signature ? createHmac('sha256', billingFixture.webhookSecret).update(`${id}.${timestamp}.${body}`).digest('base64') : 'forged'}`,
        },
      });
    };
    expect((await webhook(undefined, false)).status).toBe(403);
    expect(
      (await webhook(undefined, true, Math.floor(Date.now() / 1000) - 600))
        .status,
    ).toBe(403);
    expect(
      await database
        .prepare('SELECT COUNT(*) AS count FROM billing_subscriptions')
        .first(),
    ).toEqual({ count: 0 });
    expect((await webhook('future.unknown')).status).toBe(204);
    expect((await webhook()).status).toBe(204);
    expect((await webhook()).status).toBe(204);
    expect(
      await (await billingGet('/billing/subscriptions')).json(),
    ).toMatchObject({
      subscriptions: [
        {
          revisionId: 'example-pro-month-v1',
          amount: 1900,
          cancelAtPeriodEnd: true,
          access: true,
        },
      ],
      entitlements: ['workspace', 'export'],
    });
    expect((await billingGet('/billing/entitlements/export')).status).toBe(200);
    expect(
      await database
        .prepare('SELECT COUNT(*) AS count FROM billing_subscriptions')
        .first(),
    ).toEqual({ count: 1 });
    // A delayed active event cannot reactivate a now-unpaid subscription.
    providerSubscription = {
      ...providerSubscription,
      modified_at: '2026-11-02T00:00:00Z',
      status: 'past_due',
    };
    expect((await webhook('subscription.active')).status).toBe(204);
    expect((await billingGet('/billing/entitlements/export')).status).toBe(403);
    providerSubscription = {
      ...providerSubscription,
      modified_at: '2026-11-01T00:00:00Z',
      status: 'active',
    };
    expect((await webhook()).status).toBe(204);
    expect((await billingGet('/billing/entitlements/export')).status).toBe(403);
    providerSubscription = {
      ...providerSubscription,
      modified_at: '2026-11-03T00:00:00Z',
      status: 'active',
    };
    expect((await webhook()).status).toBe(204);
    expect((await billingGet('/billing/entitlements/export')).status).toBe(200);
    providerSubscription = {
      ...providerSubscription,
      status: 'canceled',
      ended_at: new Date().toISOString(),
    };
    expect((await webhook()).status).toBe(204);
    providerSubscription = {
      ...providerSubscription,
      status: 'active',
      ended_at: null,
    };
    expect((await webhook()).status).toBe(204);
    expect((await billingGet('/billing/entitlements/export')).status).toBe(403);
    providerUnavailable = true;
    expect((await webhook()).status).toBe(503);
    providerUnavailable = false;
    const signIn = (password: string) =>
      call('/api/auth/sign-in/email', {
        method: 'POST',
        headers: {
          'expo-origin': 'tstack://',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: 'd1@example.test', password }),
      });
    expect((await signIn('Wrong-password-9357')).status).toBe(401);
    const native = await signIn('A-long-d1-password-57!');
    expect(native.status).toBe(200);
    const nativeCookie = native.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    expect(nativeCookie).not.toBe(cookie);
    expect(
      await (await billingGet('/billing/subscriptions', nativeCookie)).json(),
    ).toEqual(await (await billingGet('/billing/subscriptions')).json());
    expect(
      (
        await call('/api/auth/sign-out', {
          method: 'POST',
          headers: {
            cookie,
            origin: 'https://attacker.example',
            'content-type': 'application/json',
          },
          body: '{}',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call('/api/auth/sign-out', {
          method: 'POST',
          headers: {
            cookie,
            origin,
            'content-type': 'application/json',
          },
          body: '{}',
        })
      ).status,
    ).toBe(200);
    expect((await call('/me', { headers: { cookie } })).status).toBe(401);
    expect(
      (await call('/me', { headers: { cookie: nativeCookie } })).status,
    ).toBe(200);
    const expiresAt = Date.now() + 3_600_000;
    await database
      .prepare('UPDATE session SET updatedAt = ?, expiresAt = ?')
      .bind(Date.now() - 2 * 86_400_000, expiresAt)
      .run();
    expect(
      (
        await call('/me', { headers: { cookie: nativeCookie } })
      ).headers.getSetCookie(),
    ).toEqual([]);
    expect(
      await database.prepare('SELECT expiresAt FROM session').first(),
    ).toEqual({ expiresAt });
    await database
      .prepare('UPDATE session SET expiresAt = ?')
      .bind(Date.now() - 1000)
      .run();
    expect(
      (await call('/me', { headers: { cookie: nativeCookie } })).status,
    ).toBe(401);
    const postOtp = (path: string, body: unknown) =>
      call(`/api/auth/${path}`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const requestCode = () =>
      postOtp('email-otp/send-verification-otp', {
        email: 'otp-d1@example.test',
        type: 'sign-in',
      });
    expect((await requestCode()).status).toBe(200);
    expect(mailbox).toHaveLength(1);
    expect(mailbox[0]!.to).toBe('otp-d1@example.test');
    const otp = mailbox[0]!.text.match(/\b\d{6}\b/)![0];
    expect(mailbox[0]!.subject).toBe('Your sign-in code');
    expect(mailbox[0]!.html).toContain(otp);
    expect(mailbox[0]!.html).toContain(
      'Use this code to sign in to your account.',
    );
    expect(
      (await database.prepare('SELECT value FROM verification').all()).results
        .map((row) => row.value)
        .join(' '),
    ).not.toContain(otp);
    const passwordless = await postOtp('sign-in/email-otp', {
      email: 'otp-d1@example.test',
      otp,
    });
    expect(passwordless.status).toBe(200);
    const otpCookie = passwordless.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    expect(
      await (await billingGet('/billing/subscriptions', otpCookie)).json(),
    ).toEqual({ subscriptions: [], entitlements: [] });
    expect(
      (await billingGet('/billing/entitlements/export', otpCookie)).status,
    ).toBe(403);
    expect(
      await (await call('/me', { headers: { cookie: otpCookie } })).json(),
    ).toMatchObject({ email: 'otp-d1@example.test', emailVerified: true });
    expect(
      (
        await postOtp('sign-in/email-otp', {
          email: 'otp-d1@example.test',
          otp,
        })
      ).status,
    ).toBe(400);
    deliveryUnavailable = true;
    const failedDelivery = await requestCode();
    expect(failedDelivery.status).toBe(503);
    expect(failedDelivery.headers.get('cache-control')).toBe('no-store');
    expect(await failedDelivery.json()).toMatchObject({
      message: 'Email delivery is unavailable. Please try again later.',
    });
    expect(mailbox).toHaveLength(1);
    const avatars = await runtime.getR2Bucket('AVATARS');
    const png = Uint8Array.from(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
        'base64',
      ),
    );
    const oversized = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(1024 * 1024));
        controller.enqueue(new Uint8Array(1024 * 1024 + 1));
        controller.close();
      },
    });
    expect(
      (
        await call('/me/avatar', {
          method: 'POST',
          headers: {
            cookie: otpCookie,
            origin,
            'content-type': 'application/octet-stream',
          },
          body: oversized,
        })
      ).status,
    ).toBe(400);
    expect((await avatars.list()).objects).toHaveLength(0);
    expect(
      (
        await call('/me/avatar', {
          method: 'POST',
          headers: {
            cookie: otpCookie,
            'content-type': 'application/octet-stream',
          },
          body: png,
        })
      ).status,
    ).toBe(204);
    expect((await avatars.list()).objects).toHaveLength(1);
    expect(
      new Uint8Array(
        await (
          await call('/me/avatar', { headers: { cookie: otpCookie } })
        ).arrayBuffer(),
      ),
    ).toEqual(png);
    expect(
      (
        await call('/me/avatar/remove', {
          method: 'POST',
          headers: { cookie: otpCookie, origin: 'https://attacker.test' },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call('/me/avatar/remove', {
          method: 'POST',
          headers: { cookie: otpCookie },
        })
      ).status,
    ).toBe(204);
    expect((await avatars.list()).objects).toHaveLength(0);
    expect(
      (
        await call('/me/avatar', {
          method: 'POST',
          headers: {
            cookie: otpCookie,
            'content-type': 'application/octet-stream',
          },
          body: png,
        })
      ).status,
    ).toBe(204);
    const otpUser = (await (
      await call('/me', { headers: { cookie: otpCookie } })
    ).json()) as { id: string };
    const deletionCheck = () =>
      billingGet('/billing/deletion-check', otpCookie);
    expect((await deletionCheck()).status).toBe(200);
    expect(await (await deletionCheck()).json()).toEqual({
      allowed: true,
      forfeitsRemainingAccess: false,
    });
    providerSubscriptionPages = [
      [
        {
          ...providerSubscription,
          id: 'otp-subscription',
          customer: { external_id: otpUser.id },
          status: 'active',
          cancel_at_period_end: false,
        },
      ],
    ];
    expect(
      (
        await call('/api/auth/delete-user', {
          method: 'POST',
          headers: {
            cookie: otpCookie,
            origin,
            'content-type': 'application/json',
          },
          body: '{}',
        })
      ).status,
    ).toBe(409);
    expect((await avatars.list()).objects).toHaveLength(1);
    const deletionRequestsStart = providerRequests.length;
    const deleteOtp = (acknowledge = false) =>
      call('/api/auth/delete-user', {
        method: 'POST',
        headers: {
          cookie: otpCookie,
          origin,
          'content-type': 'application/json',
          ...(acknowledge ? { 'x-confirm-remaining-access-loss': 'true' } : {}),
        },
        body: '{}',
      });
    expect((await call('/billing/deletion-check')).status).toBe(401);
    expect((await deleteOtp(true)).status).toBe(409);
    for (const status of [
      'active',
      'trialing',
      'past_due',
      'paused',
      'incomplete',
    ]) {
      providerSubscriptionPages[0]![0]!.status = status;
      expect(await (await deletionCheck()).json()).toEqual({
        allowed: false,
        forfeitsRemainingAccess: false,
      });
    }
    for (const status of [
      'canceled',
      'unpaid',
      'incomplete_expired',
      'trial_ended',
    ]) {
      providerSubscriptionPages[0]![0]!.status = status;
      expect(await (await deletionCheck()).json()).toEqual({
        allowed: true,
        forfeitsRemainingAccess: false,
      });
    }
    const canceledContract: Record<string, unknown> = {
      ...providerSubscriptionPages[0]![0]!,
      status: 'active',
      cancel_at_period_end: true,
    };
    providerSubscriptionPages = [
      [canceledContract],
      [
        {
          ...canceledContract,
          id: 'second-contract',
          cancel_at_period_end: false,
        },
      ],
    ];
    expect((await deleteOtp(true)).status).toBe(409);
    expect(providerRequests.at(-1)?.path).toContain('page=2');
    expect(providerRequests.at(-1)?.path).toContain(
      `external_customer_id=${otpUser.id}`,
    );
    expect(providerRequests.at(-1)?.path).not.toContain('status=');
    providerSubscriptionPages = [[canceledContract]];
    expect(await (await deletionCheck()).json()).toEqual({
      allowed: true,
      forfeitsRemainingAccess: true,
    });
    expect((await deleteOtp()).status).toBe(409);
    // The preflight is advisory: a renewal restored afterwards must block even
    // when a client sends a previously accepted loss-of-access confirmation.
    canceledContract.cancel_at_period_end = false;
    expect((await deleteOtp(true)).status).toBe(409);
    canceledContract.cancel_at_period_end = true;
    canceledContract.current_period_end = new Date(
      Date.now() - 1000,
    ).toISOString();
    expect(await (await deletionCheck()).json()).toEqual({
      allowed: true,
      forfeitsRemainingAccess: false,
    });
    canceledContract.current_period_end = new Date(
      Date.now() + 86400000,
    ).toISOString();
    providerUnavailable = true;
    expect((await deletionCheck()).status).toBe(503);
    expect((await deleteOtp(true)).status).toBe(503);
    expect((await avatars.list()).objects).toHaveLength(1);
    expect((await call('/me', { headers: { cookie: otpCookie } })).status).toBe(
      200,
    );
    providerUnavailable = false;
    // Preserve the commercial reference and recheck it even if the provider's
    // customer list no longer includes it. Local webhook state is not decisive.
    providerSubscription = {
      ...canceledContract,
      modified_at: '2026-11-04T00:00:00Z',
    };
    expect((await webhook()).status).toBe(204);
    providerSubscriptionPages = [[]];
    expect(await (await deletionCheck()).json()).toEqual({
      allowed: true,
      forfeitsRemainingAccess: true,
    });
    expect((await deleteOtp()).status).toBe(409);
    expect(
      (
        await call('/api/auth/delete-user', {
          method: 'POST',
          headers: {
            cookie: otpCookie,
            origin,
            'content-type': 'application/json',
            'x-confirm-remaining-access-loss': 'true',
          },
          body: '{}',
        })
      ).status,
    ).toBe(200);
    expect((await avatars.list()).objects).toHaveLength(0);
    expect((await call('/me', { headers: { cookie: otpCookie } })).status).toBe(
      401,
    );
    expect(
      await database
        .prepare(
          'SELECT COUNT(*) AS count FROM billing_subscriptions WHERE user_id = ?',
        )
        .bind(otpUser.id)
        .first(),
    ).toEqual({ count: 1 });
    expect(
      providerRequests
        .slice(deletionRequestsStart)
        .every((request) => request.body === null),
    ).toBe(true);
    // Exercise signature verification in workerd, not only the Bun runtime.
    const wallet = privateKeyToAccount(`0x${'56'.repeat(32)}`);
    const nonce = (await (await postOtp('siwe/nonce', {})).json()) as {
      nonce: string;
    };
    const message = new SiweMessage({
      domain: 'localhost:3000',
      uri: origin,
      address: wallet.address,
      version: '1',
      chainId: 8453,
      nonce: nonce.nonce,
      issuedAt: new Date(Date.now() - 1000).toISOString(),
      expirationTime: new Date(Date.now() + 300_000).toISOString(),
    }).prepareMessage();
    const proof = { message, signature: await wallet.signMessage({ message }) };
    const walletSignIn = await postOtp('siwe/verify', proof);
    expect(walletSignIn.status).toBe(200);
    const walletCookie = walletSignIn.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ');
    expect(
      await (await call('/me', { headers: { cookie: walletCookie } })).json(),
    ).toMatchObject({ email: '', emailVerified: false });
    expect((await postOtp('siwe/verify', proof)).status).toBe(401);
    await database
      .prepare('UPDATE session SET updatedAt = ?, expiresAt = ?')
      .bind(Date.now() - 2 * 86_400_000, expiresAt)
      .run();
    expect(
      (
        await call('/me', { headers: { cookie: walletCookie } })
      ).headers.getSetCookie(),
    ).toEqual([]);
    expect(
      (
        await database.prepare('SELECT expiresAt FROM session').all()
      ).results.every((session) => session.expiresAt === expiresAt),
    ).toBe(true);
    await database.exec('DROP TABLE session');
    const unavailable = await call('/me', {
      headers: { cookie: nativeCookie },
    });
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toMatchObject({
      message: 'Storage is unavailable',
    });
  } finally {
    await runtime?.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 60_000);
