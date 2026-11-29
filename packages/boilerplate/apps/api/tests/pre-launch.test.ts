import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  Miniflare,
  Response as WorkerResponse,
  type MiniflareOptions,
} from 'miniflare';
import { applyMigrations } from '@alchemy.run/better-auth/Migrate';
import { RuntimeContext } from 'alchemy';
import { Effect } from 'effect';
import { expect, it } from 'vitest';
import { SiweMessage } from 'siwe';
import { privateKeyToAccount } from 'viem/accounts';
import { authOptions } from '../src/lib/auth.js';
import { startApi } from './api-process.js';

const origin = 'http://localhost:3000';
const password = 'A-pre-launch-password-47!';
const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

interface Fixture {
  call: (request: Request) => Promise<Response>;
  mode: (closed: boolean) => Promise<void>;
  code: (email: string) => Promise<string>;
  counts: () => Promise<unknown>;
}

// Run the same public contract against the actual Bun API and workerd/D1.
async function accountContract(fixture: Fixture) {
  let requestId = 0;
  const post = (
    path: string,
    body: unknown,
    cookie = '',
    requestOrigin = origin,
  ) =>
    fixture.call(
      new Request(`${origin}/api/auth/${path}`, {
        method: 'POST',
        headers: {
          origin: requestOrigin,
          cookie,
          'content-type': 'application/json',
          'cf-connecting-ip': `198.18.0.${++requestId}`,
        },
        body: JSON.stringify(body),
      }),
    );
  const signup = (email: string) =>
    post('sign-up/email', { email, password, name: 'Existing user' });
  const otp = async (email: string) => {
    expect(
      (
        await post('email-otp/send-verification-otp', {
          email,
          type: 'sign-in',
        })
      ).status,
    ).toBe(200);
    return fixture.code(email);
  };
  const wallet = privateKeyToAccount(`0x${'12'.repeat(32)}`);
  const newcomer = privateKeyToAccount(`0x${'34'.repeat(32)}`);
  async function proof(account = wallet, chainId = 1) {
    const { nonce } = (await (await post('siwe/nonce', {})).json()) as {
      nonce: string;
    };
    const message = new SiweMessage({
      domain: 'localhost:3000',
      uri: origin,
      address: account.address,
      version: '1',
      chainId,
      nonce,
      issuedAt: new Date(Date.now() - 1000).toISOString(),
      expirationTime: new Date(Date.now() + 300_000).toISOString(),
    }).prepareMessage();
    return { message, signature: await account.signMessage({ message }) };
  }
  const verified = 'verified@example.test';
  const unverified = 'unverified@example.test';
  const newEmail = 'new@example.test';
  expect((await signup(verified)).status).toBe(200);
  expect(
    (
      await post('email-otp/verify-email', {
        email: verified,
        otp: await fixture.code(verified),
      })
    ).status,
  ).toBe(200);
  expect((await signup(unverified)).status).toBe(200);
  const session = await post('sign-in/email', { email: verified, password });
  expect(session.status).toBe(200);
  const cookie = cookieFrom(session);
  expect((await post('siwe/verify', await proof())).status).toBe(200);
  // Start first-use proofs while open, finish them only after closing.
  const pendingOtp = await otp(newEmail);
  const pendingWallet = await proof(newcomer);
  await fixture.mode(true);
  const before = await fixture.counts();
  const refused = await Promise.all([
    signup('direct@example.test'),
    post(
      'sign-up/email',
      {
        email: 'native@example.test',
        password,
        name: 'Native user',
      },
      '',
      'tstack://',
    ),
    post('sign-in/email-otp', { email: newEmail, otp: pendingOtp }),
    post('siwe/verify', pendingWallet),
  ]);
  for (const response of refused) {
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(cookieFrom(response)).not.toContain('session_token=');
  }
  expect(await refused[0]!.json()).toMatchObject({
    code: 'EMAIL_PASSWORD_SIGN_UP_DISABLED',
  });
  expect(await refused[1]!.json()).toMatchObject({
    code: 'EMAIL_PASSWORD_SIGN_UP_DISABLED',
  });
  expect(await refused[3]!.json()).toMatchObject({ code: 'SIGNUP_CLOSED' });
  expect(await fixture.counts()).toEqual(before);
  const capture = await fixture.call(
    new Request(`${origin}/public/email-captures`, {
      method: 'POST',
      headers: {
        origin: 'http://localhost:4323',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        email: 'visitor@example.test',
        consent: true,
        source: 'pre-launch',
        consentVersion: 'updates-v1',
      }),
    }),
  );
  expect(capture.status).toBe(200);
  expect(await capture.json()).toEqual({ accepted: true });
  expect(await fixture.counts()).toEqual(before);
  // Native OTP suppresses mail for unknown addresses without enumeration.
  expect(
    (
      await post('email-otp/send-verification-otp', {
        email: 'unknown@example.test',
        type: 'sign-in',
      })
    ).status,
  ).toBe(200);
  await expect(fixture.code('unknown@example.test')).rejects.toThrow();
  expect(
    (await fixture.call(new Request(`${origin}/me`, { headers: { cookie } })))
      .status,
  ).toBe(200);
  expect((await fixture.call(new Request(`${origin}/health`))).status).toBe(
    200,
  );
  expect(
    (await post('sign-in/email', { email: verified, password })).status,
  ).toBe(200);
  const verifiedOtp = await post('sign-in/email-otp', {
    email: verified,
    otp: await otp(verified),
  });
  expect(verifiedOtp.status).toBe(200);
  expect(
    (await post('sign-in/email', { email: verified, password })).status,
  ).toBe(200);
  const promotion = await post('sign-in/email-otp', {
    email: unverified,
    otp: await otp(unverified),
  });
  expect(promotion.status).toBe(200);
  expect((await promotion.json()).user).toMatchObject({
    email: unverified,
    emailVerified: true,
  });
  // Native first-proof promotion still removes the unproven password.
  expect(
    (await post('sign-in/email', { email: unverified, password })).status,
  ).toBe(401);
  expect((await post('siwe/verify', await proof(wallet, 8453))).status).toBe(
    200,
  );
  expect(
    (await post('email-otp/request-password-reset', { email: verified }))
      .status,
  ).toBe(200);
  expect(
    (
      await post('email-otp/reset-password', {
        email: verified,
        otp: await fixture.code(verified),
        password: `${password}reset`,
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await post('sign-in/email', {
        email: verified,
        password: `${password}reset`,
      })
    ).status,
  ).toBe(200);
  await fixture.mode(false);
  expect((await signup('reopened@example.test')).status).toBe(200);
  expect(
    (
      await post('sign-in/email-otp', {
        email: newEmail,
        otp: await otp(newEmail),
      })
    ).status,
  ).toBe(200);
  expect((await post('siwe/verify', await proof(newcomer))).status).toBe(200);
}

const countSql = `SELECT
  (SELECT count(*) FROM user) AS users,
  (SELECT count(*) FROM account) AS accounts,
  (SELECT count(*) FROM session) AS sessions,
  (SELECT count(*) FROM walletAddress) AS wallets`;

it('honors shell-exported pre-launch closure through the root Turbo dev task in CI', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-pre-launch-turbo-'));
  const filename = join(directory, 'auth.sqlite');
  const app = await startApi(
    filename,
    { PRE_LAUNCH: 'true', CI: 'true', GITHUB_ACTIONS: 'true' },
    'turbo',
  );
  const post = (path: string, body: unknown) =>
    app.handler(
      new Request(`${origin}/api/auth/${path}`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );
  try {
    const wallet = privateKeyToAccount(`0x${'56'.repeat(32)}`);
    const { nonce } = await (await post('siwe/nonce', {})).json();
    const message = new SiweMessage({
      domain: 'localhost:3000',
      uri: origin,
      address: wallet.address,
      version: '1',
      chainId: 1,
      nonce,
      issuedAt: new Date(Date.now() - 1000).toISOString(),
      expirationTime: new Date(Date.now() + 300_000).toISOString(),
    }).prepareMessage();
    const response = await post('siwe/verify', {
      message,
      signature: await wallet.signMessage({ message }),
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'SIGNUP_CLOSED' });
    const database = new DatabaseSync(filename);
    try {
      expect(database.prepare(countSql).get()).toMatchObject({
        users: 0,
        accounts: 0,
        sessions: 0,
        wallets: 0,
      });
    } finally {
      database.close();
    }
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);

it('closes all first-use account paths while preserving existing access on the real Bun API, then reopens', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-pre-launch-bun-'));
  const filename = join(directory, 'auth.sqlite');
  let app = await startApi(filename, {
    PRE_LAUNCH: 'false',
    EMAIL_CAPTURE_PROTECTION: 'disabled',
  });
  try {
    await accountContract({
      call: (request) => app.handler(request),
      async mode(closed) {
        await app.dispose();
        app = await startApi(filename, {
          PRE_LAUNCH: String(closed),
          EMAIL_CAPTURE_PROTECTION: 'disabled',
        });
      },
      async code(email) {
        const folder = `${filename}.emails`;
        const files = await Promise.all(
          (await readdir(folder)).map(async (file) => ({
            path: join(folder, file),
            time: (await stat(join(folder, file))).mtimeMs,
          })),
        );
        for (const file of files.sort((a, b) => b.time - a.time)) {
          const message = JSON.parse(await readFile(file.path, 'utf8')) as {
            to: string;
            text: string;
          };
          if (message.to === email) return message.text.match(/\b\d{6}\b/)![0];
        }
        throw new Error('No captured email');
      },
      async counts() {
        const database = new DatabaseSync(filename);
        try {
          return database.prepare(countSql).get();
        } finally {
          database.close();
        }
      },
    });
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 60_000);

it('enforces the same contract and native GitHub/X callbacks on workerd/D1 without provider delivery', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-pre-launch-d1-'));
  const mailbox: Array<{ to: string; text: string }> = [];
  let runtime: Miniflare | undefined;
  let identity = {
    id: 'existing',
    email: 'social@example.test',
    verified: true,
  };
  try {
    const bundle = join(directory, 'worker.mjs');
    await promisify(execFile)('bun', [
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
    const options = (closed: boolean): MiniflareOptions => ({
      workers: [
        {
          dev: {
            outboundService: {
              type: 'fetcher',
              async handler(request) {
                const url = new URL(request.url);
                const json = (body: unknown) =>
                  new WorkerResponse(JSON.stringify(body), {
                    headers: { 'content-type': 'application/json' },
                  });
                if (url.hostname === 'mailbox.example.test') {
                  mailbox.push(
                    (await request.json()) as { to: string; text: string },
                  );
                  return new WorkerResponse('Accepted');
                }
                if (
                  url.href === 'https://github.com/login/oauth/access_token' ||
                  url.href === 'https://api.x.com/2/oauth2/token'
                )
                  return json({
                    access_token: 'offline-token',
                    token_type: 'Bearer',
                    scope: 'read:user user:email users.read users.email',
                  });
                if (url.href === 'https://api.github.com/user')
                  return json({
                    id: identity.id,
                    login: identity.id,
                    name: 'Offline GitHub',
                    email: identity.email,
                  });
                if (url.href === 'https://api.github.com/user/emails')
                  return json([
                    {
                      email: identity.email,
                      primary: true,
                      verified: identity.verified,
                    },
                  ]);
                if (
                  url.hostname === 'api.x.com' &&
                  url.pathname === '/2/users/me'
                )
                  return json({
                    data: {
                      id: identity.id,
                      name: 'Offline X',
                      username: identity.id,
                      ...(identity.verified
                        ? { confirmed_email: identity.email }
                        : { email: identity.email }),
                    },
                  });
                throw new Error(
                  `Unexpected offline request: ${url.origin}${url.pathname}`,
                );
              },
            },
          },
          config: {
            name: 'api',
            compatibilityDate: '2026-10-26',
            compatibilityFlags: ['nodejs_compat'],
            manifest: {
              mainModule: 'worker.mjs',
              modules: { 'worker.mjs': { type: 'esm', contents: '' } },
            },
            env: {
              DB: { type: 'd1', id: 'local-pre-launch' },
              AVATARS: { type: 'r2', name: 'local-pre-launch-avatars' },
              PRE_LAUNCH: { type: 'json', value: closed },
              TEST_OAUTH: { type: 'json', value: true },
              CAPTURE_CONFIG: {
                type: 'json',
                value: JSON.stringify({ EMAIL_CAPTURE_PROTECTION: 'disabled' }),
              },
            },
          },
        },
      ],
    });
    const contents = await readFile(bundle, 'utf8');
    const configured = (closed: boolean) => {
      const config = options(closed);
      config.workers![0]!.config!.manifest!.modules!['worker.mjs'] = {
        type: 'esm',
        contents,
      };
      return config;
    };
    runtime = new Miniflare(configured(false));
    let database = await runtime.getD1Database('DB');
    for (const file of [
      '0001_metadata.sql',
      '0002_billing.sql',
      '0003_email_capture.sql',
    ])
      for (const statement of (await readFile(`migrations/${file}`, 'utf8'))
        .split(';')
        .filter((sql) => sql.trim()))
        await database.prepare(statement).run();
    await Effect.runPromise(
      applyMigrations(
        {
          identity: { databaseId: 'local-pre-launch' },
          connect: Effect.succeed(Effect.succeed(database)),
        },
        {
          ...authOptions({
            secret: 'd1-test-secret-not-for-production-29385',
            baseURL: origin,
            webOrigin: origin,
          }),
          secret: 'd1-test-secret-not-for-production-29385',
        },
      ).pipe(Effect.provide(RuntimeContext.phantom)),
    );
    const call = async (request: Request) => {
      const response = await runtime!.dispatchFetch(request.url, {
        method: request.method,
        headers: [...request.headers.entries()],
        ...(request.method === 'POST' ? { body: await request.text() } : {}),
        redirect: 'manual',
      });
      return new Response(await response.arrayBuffer(), {
        status: response.status,
        headers: [...response.headers.entries()],
      });
    };
    const mode = async (closed: boolean) => {
      await runtime!.setOptions(configured(closed));
      database = await runtime!.getD1Database('DB');
    };
    await accountContract({
      call,
      mode,
      async code(email) {
        const message = [...mailbox]
          .reverse()
          .find((message) => message.to === email);
        if (!message) throw new Error('No captured email');
        return message.text.match(/\b\d{6}\b/)![0];
      },
      counts: () => database.prepare(countSql).first(),
    });
    let requestId = 100;
    async function begin(provider: string) {
      const response = await call(
        new Request(`${origin}/api/auth/sign-in/social`, {
          method: 'POST',
          headers: {
            origin,
            'content-type': 'application/json',
            'cf-connecting-ip': `198.19.0.${++requestId}`,
          },
          body: JSON.stringify({
            provider,
            callbackURL: `${origin}/account`,
            errorCallbackURL: `${origin}/login`,
            disableRedirect: true,
            requestSignUp: true,
          }),
        }),
      );
      expect(response.status).toBe(200);
      const state = new URL((await response.json()).url).searchParams.get(
        'state',
      )!;
      return () =>
        call(
          new Request(
            `${origin}/api/auth/callback/${provider}?code=offline-code&state=${encodeURIComponent(state)}`,
            {
              headers: {
                cookie: cookieFrom(response),
                'cf-connecting-ip': `198.19.0.${++requestId}`,
              },
            },
          ),
        );
    }
    for (const provider of ['github', 'twitter']) {
      await mode(false);
      identity = {
        id: `${provider}-existing`,
        email: `${provider}@example.test`,
        verified: provider === 'github',
      };
      const registered = await (await begin(provider))();
      expect(registered.status).toBe(302);
      expect(registered.headers.get('location')).toBe(`${origin}/account`);
      expect(cookieFrom(registered)).toContain('session_token=');
      const pending = await begin(provider);
      identity = {
        id: `${provider}-new`,
        email: `${provider}-new@example.test`,
        verified: true,
      };
      await mode(true);
      const before = await database.prepare(countSql).first();
      const denied = await pending();
      expect(denied.headers.get('location')).toContain('error=SIGNUP_CLOSED');
      expect(cookieFrom(denied)).not.toContain('session_token=');
      expect(await database.prepare(countSql).first()).toEqual(before);
      identity = { ...identity, verified: false };
      const unverifiedNew = await (await begin(provider))();
      expect(unverifiedNew.headers.get('location')).toContain(
        'error=SIGNUP_CLOSED',
      );
      expect(cookieFrom(unverifiedNew)).not.toContain('session_token=');
      expect(await database.prepare(countSql).first()).toEqual(before);
      // An unlinked identity must not claim an existing email, verified or not.
      for (const verified of [false, true]) {
        identity = {
          id: `${provider}-attacker`,
          email: 'verified@example.test',
          verified,
        };
        const spoof = await (await begin(provider))();
        expect(spoof.headers.get('location')).toContain(
          'error=account_not_linked',
        );
        expect(cookieFrom(spoof)).not.toContain('session_token=');
        expect(await database.prepare(countSql).first()).toEqual(before);
      }
      identity = {
        id: `${provider}-existing`,
        email: `${provider}@example.test`,
        verified: provider === 'github',
      };
      const returning = await (await begin(provider))();
      expect(returning.headers.get('location')).toBe(`${origin}/account`);
      expect(
        (
          await call(
            new Request(`${origin}/me`, {
              headers: { cookie: cookieFrom(returning) },
            }),
          )
        ).status,
      ).toBe(200);
      // Reopening restores new OAuth accounts too, with no retained deny state.
      await mode(false);
      identity = {
        id: `${provider}-reopened`,
        email: `${provider}-reopened@example.test`,
        verified: true,
      };
      expect((await (await begin(provider))()).headers.get('location')).toBe(
        `${origin}/account`,
      );
    }
  } finally {
    await runtime?.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 90_000);
