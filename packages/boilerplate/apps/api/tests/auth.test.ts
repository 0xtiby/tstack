import { expect, it } from '@effect/vitest';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startApi } from './api-process.js';
import { SiweMessage } from 'siwe';
import { privateKeyToAccount } from 'viem/accounts';

const origin = 'http://localhost:3000';
const credentials = {
  email: 'alex@example.test',
  password: 'A-long-test-password-47!',
};

const cookieFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

it('enables only configured OAuth providers and validates web/native callbacks before redirecting', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-oauth-'));
  const filename = join(directory, 'auth.sqlite');
  let app = await startApi(filename, {
    GITHUB_CLIENT_ID: 'fixture-id',
    GITHUB_CLIENT_SECRET: '',
    TWITTER_CLIENT_ID: '',
    TWITTER_CLIENT_SECRET: '',
  });
  let requestId = 0;
  const post = (provider: string, callbackURL: string) =>
    app.handler(
      new Request(`${origin}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin,
          'cf-connecting-ip': `203.0.113.${++requestId}`,
        },
        body: JSON.stringify({ provider, callbackURL, disableRedirect: true }),
      }),
    );
  try {
    expect((await post('github', `${origin}/account`)).status).toBe(404);
    await app.dispose();
    app = await startApi(filename, {
      GITHUB_CLIENT_ID: 'fixture-id',
      GITHUB_CLIENT_SECRET: 'fixture-secret',
      TWITTER_CLIENT_ID: 'fixture-x-id',
      TWITTER_CLIENT_SECRET: 'fixture-x-secret',
    });
    for (const [provider, host] of [
      ['github', 'github.com'],
      ['twitter', 'x.com'],
    ] as const) {
      for (const callback of [`${origin}/account`, 'tstack://']) {
        const response = await post(provider, callback);
        expect(response.status).toBe(200);
        const location = new URL((await response.json()).url);
        expect(location.hostname).toBe(host);
        expect(location.searchParams.get('redirect_uri')).toBe(
          `${origin}/api/auth/callback/${provider}`,
        );
        expect(location.searchParams.get('state')).toBeTruthy();
        expect(cookieFrom(response)).not.toBe('');
      }
      expect(
        (await post(provider, 'https://attacker.example/account')).status,
      ).toBe(403);
    }
    const callback = await app.handler(
      new Request(
        `${origin}/api/auth/callback/github?state=forged&code=unused`,
      ),
    );
    expect(callback.status).toBe(302);
    expect(callback.headers.get('location')).toContain('error=');
    expect(cookieFrom(callback)).not.toContain('session_token=');
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);

it('authenticates a wallet without a real email, rejects invalid proofs and reuses its identity across chains', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-siwe-'));
  const filename = join(directory, 'auth.sqlite');
  const app = await startApi(filename);
  // Public deterministic fixture, never a funded wallet.
  const wallet = privateKeyToAccount(`0x${'12'.repeat(32)}`);
  const other = privateKeyToAccount(`0x${'34'.repeat(32)}`);
  let requestId = 0;
  const post = (path: string, body: unknown) =>
    app.handler(
      new Request(`${origin}/api/auth/${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin,
          'cf-connecting-ip': `203.0.113.${++requestId}`,
        },
        body: JSON.stringify(body),
      }),
    );
  async function proof(
    overrides: Partial<SiweMessage> = {},
    wrongSigner = false,
  ) {
    const nonce = (await (await post('siwe/nonce', {})).json()) as {
      nonce: string;
    };
    const issuedAt = new Date(Date.now() - 1000);
    const message = new SiweMessage({
      domain: 'localhost:3000',
      uri: origin,
      address: wallet.address,
      version: '1',
      chainId: 1,
      nonce: nonce.nonce,
      issuedAt: issuedAt.toISOString(),
      expirationTime: new Date(Date.now() + 300_000).toISOString(),
      ...overrides,
    }).prepareMessage();
    return {
      message,
      signature: await (wrongSigner ? other : wallet).signMessage({ message }),
    };
  }
  try {
    const signed = await proof();
    const first = await post('siwe/verify', signed);
    expect(first.status).toBe(200);
    const cookie = cookieFrom(first);
    const profile = await app.handler(
      new Request(`${origin}/me`, { headers: { cookie } }),
    );
    expect(profile.status).toBe(200);
    const user = (await profile.json()) as {
      id: string;
      email: string;
      emailVerified: boolean;
    };
    expect(user.emailVerified).toBe(false);
    expect(user.email).toBe('');
    expect((await post('siwe/verify', signed)).status).toBe(401);
    for (const invalid of [
      await proof({ domain: 'attacker.example' }),
      await proof({ uri: 'https://attacker.example' }),
      await proof({ chainId: 56 }),
      await proof({ expirationTime: new Date(Date.now() - 500).toISOString() }),
      await proof({}, true),
    ])
      expect((await post('siwe/verify', invalid)).status).toBe(401);
    const second = await post('siwe/verify', await proof({ chainId: 8453 }));
    expect(second.status).toBe(200);
    expect((await second.json()).user.id).toBe(user.id);
    const database = new DatabaseSync(filename);
    try {
      expect(
        database.prepare('SELECT count(*) AS count FROM user').get()?.count,
      ).toBe(1);
      database.exec('UPDATE session SET expiresAt = 0');
    } finally {
      database.close();
    }
    expect(
      (await app.handler(new Request(`${origin}/me`, { headers: { cookie } })))
        .status,
    ).toBe(401);
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);

it('requires a verification code before password access, then resets with a single-use code', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-password-proof-'));
  const filename = join(directory, 'auth.sqlite');
  const app = await startApi(filename);
  let requestId = 0;
  const post = (path: string, body: unknown) =>
    app.handler(
      new Request(`${origin}/api/auth/${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin,
          'cf-connecting-ip': `203.0.113.${++requestId}`,
        },
        body: JSON.stringify(body),
      }),
    );
  const latestCode = async (subject: string) => {
    const files = await readdir(`${filename}.emails`);
    const messages = await Promise.all(
      files.map(async (file) => ({
        file,
        time: (await stat(join(`${filename}.emails`, file))).mtimeMs,
      })),
    );
    const latest = messages.sort((a, b) => b.time - a.time)[0]!;
    const message = JSON.parse(
      await readFile(join(`${filename}.emails`, latest.file), 'utf8'),
    ) as { subject: string; text: string; html: string };
    const otp = message.text.match(/\b\d{6}\b/)![0];
    expect(message.subject).toBe(subject);
    for (const body of [message.text, message.html]) {
      expect(body).toContain(subject);
      expect(body).toContain(otp);
    }
    return otp;
  };
  try {
    const signup = await post('sign-up/email', {
      ...credentials,
      name: 'Alex',
    });
    expect(signup.status).toBe(200);
    expect(cookieFrom(signup)).toBe('');
    const denied = await post('sign-in/email', credentials);
    expect(denied.status).toBe(403);
    expect(await denied.json()).toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
    const code = await latestCode('Verify your email address');
    expect(
      (
        await post('email-otp/verify-email', {
          email: credentials.email,
          otp: code,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post('email-otp/verify-email', {
          email: credentials.email,
          otp: code,
        })
      ).status,
    ).toBe(400);
    const signedIn = await post('sign-in/email', credentials);
    expect(signedIn.status).toBe(200);
    const cookie = cookieFrom(signedIn);
    expect(
      (await app.handler(new Request(`${origin}/me`, { headers: { cookie } })))
        .status,
    ).toBe(200);
    expect(
      (
        await post('email-otp/request-password-reset', {
          email: credentials.email,
        })
      ).status,
    ).toBe(200);
    const otp = await latestCode('Reset your password');
    const password = 'Replacement-password-84!';
    expect(
      (
        await post('email-otp/reset-password', {
          email: credentials.email,
          otp,
          password: 'short',
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await post('email-otp/reset-password', {
          email: credentials.email,
          otp,
          password,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await post('email-otp/reset-password', {
          email: credentials.email,
          otp,
          password,
        })
      ).status,
    ).toBe(400);
    expect(
      (await app.handler(new Request(`${origin}/me`, { headers: { cookie } })))
        .status,
    ).toBe(401);
    expect((await post('sign-in/email', credentials)).status).toBe(401);
    expect(
      (await post('sign-in/email', { email: credentials.email, password }))
        .status,
    ).toBe(200);
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);

it('signs in with a locally captured email code without a password', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-email-otp-'));
  const filename = join(directory, 'auth.sqlite');
  const app = await startApi(filename);
  const post = (path: string, body: unknown) =>
    app.handler(
      new Request(`${origin}/api/auth/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify(body),
      }),
    );
  try {
    const requested = await post('email-otp/send-verification-otp', {
      email: 'code@example.test',
      type: 'sign-in',
    });
    expect(requested.status).toBe(200);
    expect(requested.headers.get('cache-control')).toBe('no-store');
    const inbox = `${filename}.emails`;
    const files = await readdir(inbox);
    expect(files).toHaveLength(1);
    const path = join(inbox, files[0]!);
    const email = JSON.parse(await readFile(path, 'utf8')) as {
      to: string;
      subject: string;
      text: string;
      html: string;
    };
    expect(email.to).toBe('code@example.test');
    expect(email.subject).toBe('Your sign-in code');
    expect(email.text).toContain('Use this code to sign in to your account.');
    const otp = email.text.match(/\b\d{6}\b/)?.[0];
    expect(otp).toMatch(/^\d{6}$/);
    expect(email.html).toContain(otp);
    expect(email.html).toContain('Use this code to sign in to your account.');
    expect(email.html).toContain('Your SaaS');
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    const database = new DatabaseSync(filename);
    try {
      const stored = database
        .prepare('SELECT value, expiresAt FROM verification')
        .get()!;
      expect(stored.value).not.toContain(otp);
      const remaining =
        new Date(String(stored.expiresAt)).getTime() - Date.now();
      expect(remaining).toBeGreaterThan(290_000);
      expect(remaining).toBeLessThanOrEqual(300_000);
    } finally {
      database.close();
    }
    const response = await post('sign-in/email-otp', {
      email: email.to,
      otp,
      name: 'Code User',
    });
    expect(response.status).toBe(200);
    const cookie = cookieFrom(response);
    expect(cookie).not.toBe('');
    const profile = await app.handler(
      new Request(`${origin}/me`, { headers: { cookie } }),
    );
    expect(profile.status).toBe(200);
    expect(await profile.json()).toMatchObject({
      email: email.to,
      emailVerified: true,
      name: 'Code User',
    });
    expect(
      (await post('sign-in/email-otp', { email: email.to, otp })).status,
    ).toBe(400);
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);

it('expires codes, limits guessing and sending, and rejects hostile origins', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-otp-security-'));
  const filename = join(directory, 'auth.sqlite');
  const app = await startApi(filename);
  const database = new DatabaseSync(filename);
  let requestNumber = 0;
  const post = (
    path: string,
    body: unknown,
    requestOrigin = origin,
    clientIp = '203.0.113.1',
  ) =>
    app.handler(
      new Request(`${origin}/api/auth/${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: requestOrigin,
          'cf-connecting-ip': clientIp,
          'x-forwarded-for': `198.51.100.${++requestNumber}`,
        },
        body: JSON.stringify(body),
      }),
    );
  const send = (email: string) =>
    post('email-otp/send-verification-otp', { email, type: 'sign-in' });
  const inbox = `${filename}.emails`;
  const codeFor = async (recipient: string) => {
    for (const file of await readdir(inbox)) {
      const email = JSON.parse(await readFile(join(inbox, file), 'utf8')) as {
        to: string;
        text: string;
      };
      if (email.to === recipient) return email.text.match(/\b\d{6}\b/)![0];
    }
    throw new Error('No captured email for the expected recipient');
  };
  try {
    expect(
      (
        await post(
          'email-otp/send-verification-otp',
          { email: 'hostile@example.test', type: 'sign-in' },
          'https://attacker.example',
        )
      ).status,
    ).toBe(403);
    expect((await send('expired@example.test')).status).toBe(200);
    const expired = await codeFor('expired@example.test');
    database
      .prepare('UPDATE verification SET expiresAt = ?')
      .run(new Date(Date.now() - 1000).toISOString());
    const expiredResponse = await post('sign-in/email-otp', {
      email: 'expired@example.test',
      otp: expired,
    });
    expect(expiredResponse.status).toBe(400);
    expect(await expiredResponse.json()).toMatchObject({ code: 'OTP_EXPIRED' });
    expect((await send('guess@example.test')).status).toBe(200);
    const valid = await codeFor('guess@example.test');
    const wrong = valid === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 3; attempt++) {
      // Isolate OTP attempt limits from the separate per-IP HTTP rate limit.
      database.exec('UPDATE rateLimit SET lastRequest = 0');
      const response = await post('sign-in/email-otp', {
        email: 'guess@example.test',
        otp: wrong,
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: 'INVALID_OTP' });
    }
    database.exec('UPDATE rateLimit SET lastRequest = 0');
    const exhausted = await post('sign-in/email-otp', {
      email: 'guess@example.test',
      otp: valid,
    });
    expect(exhausted.status).toBe(403);
    expect(await exhausted.json()).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
    // A new rate-limit window permits three sends, including resends, not four.
    for (let count = 0; count < 3; count++)
      expect((await send('limited@example.test')).status).toBe(200);
    expect((await send('limited@example.test')).status).toBe(429);
    expect(await readdir(inbox)).toHaveLength(5);
    expect(
      (
        await post(
          'email-otp/send-verification-otp',
          { email: 'other@example.test', type: 'sign-in' },
          origin,
          '203.0.113.2',
        )
      ).status,
    ).toBe(200);
  } finally {
    database.close();
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);

it('proves email ownership before retaining existing access and rotates resent codes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-otp-ownership-'));
  const filename = join(directory, 'auth.sqlite');
  const app = await startApi(filename);
  const database = new DatabaseSync(filename);
  const post = async (path: string, body: unknown) => {
    // This scenario isolates ownership/rotation from HTTP throttling.
    database.exec('UPDATE rateLimit SET lastRequest = 0');
    return app.handler(
      new Request(`${origin}/api/auth/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin },
        body: JSON.stringify(body),
      }),
    );
  };
  try {
    await app.handler(new Request(`${origin}/health`));
    for (const verified of [true, false]) {
      const email = `${verified ? 'verified' : 'unverified'}@example.test`;
      const signup = await post('sign-up/email', {
        ...credentials,
        email,
        name: 'Existing User',
      });
      expect(signup.status).toBe(200);
      // Model a legacy unverified session too: new signups no longer receive one.
      database
        .prepare('UPDATE user SET emailVerified = 1 WHERE email = ?')
        .run(email);
      const oldCookie = cookieFrom(
        await post('sign-in/email', { ...credentials, email }),
      );
      if (!verified)
        database
          .prepare('UPDATE user SET emailVerified = 0 WHERE email = ?')
          .run(email);
      expect(
        (
          await app.handler(
            new Request(`${origin}/me`, { headers: { cookie: oldCookie } }),
          )
        ).status,
      ).toBe(verified ? 200 : 401);
      let files: string[] = await readdir(`${filename}.emails`).catch(() => []);
      let otp = '';
      let previousOtp = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        expect(
          (
            await post('email-otp/send-verification-otp', {
              email,
              type: 'sign-in',
            })
          ).status,
        ).toBe(200);
        const nextFiles = await readdir(`${filename}.emails`);
        const newFile = nextFiles.find((file) => !files.includes(file))!;
        const message = JSON.parse(
          await readFile(join(`${filename}.emails`, newFile), 'utf8'),
        ) as { text: string };
        previousOtp = otp;
        otp = message.text.match(/\b\d{6}\b/)![0];
        files = nextFiles;
      }
      // A rare random repeat is still the current code, not a stale code.
      if (previousOtp !== otp)
        expect(
          (await post('sign-in/email-otp', { email, otp: previousOtp })).status,
        ).toBe(400);
      const signedIn = await post('sign-in/email-otp', { email, otp });
      expect(signedIn.status).toBe(200);
      expect(
        await (
          await app.handler(
            new Request(`${origin}/me`, {
              headers: { cookie: cookieFrom(signedIn) },
            }),
          )
        ).json(),
      ).toMatchObject({ email, emailVerified: true });
      expect(
        (
          await app.handler(
            new Request(`${origin}/me`, { headers: { cookie: oldCookie } }),
          )
        ).status,
      ).toBe(verified ? 200 : 401);
      expect(
        (await post('sign-in/email', { ...credentials, email })).status,
      ).toBe(verified ? 200 : 401);
    }
  } finally {
    database.close();
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);

it('persists independent web/native sessions and enforces revocation, expiry and origins', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-auth-'));
  const filename = join(directory, 'auth.sqlite');
  let app = await startApi(filename);
  const call = (path: string, options?: RequestInit) =>
    app.handler(new Request(`${origin}${path}`, options));
  const post = (path: string, body: unknown, headers: HeadersInit = {}) =>
    call(`/api/auth/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, ...headers },
      body: JSON.stringify(body),
    });
  try {
    expect((await call('/me')).status).toBe(401);
    expect(
      (
        await post('sign-up/email', {
          ...credentials,
          name: 'Alex',
          password: 'short',
        })
      ).status,
    ).toBe(400);
    const signup = await post('sign-up/email', {
      ...credentials,
      name: 'Alex Example',
    });
    expect(signup.status).toBe(200);
    const setupDatabase = new DatabaseSync(filename);
    setupDatabase.prepare('UPDATE user SET emailVerified = 1').run();
    setupDatabase.close();
    const webSignIn = await post('sign-in/email', credentials);
    const webCookie = cookieFrom(webSignIn);
    expect(webCookie).not.toBe('');
    expect(
      webSignIn.headers
        .getSetCookie()
        .some((cookie) => /httponly/i.test(cookie)),
    ).toBe(true);
    expect(
      (
        await call('/me', {
          headers: { cookie: 'better-auth.session_token=forged' },
        })
      ).status,
    ).toBe(401);
    const profile = await call('/me', { headers: { cookie: webCookie } });
    expect(profile.headers.get('cache-control')).toBe('no-store');
    expect(await profile.json()).toEqual({
      id: expect.any(String),
      name: 'Alex Example',
      email: credentials.email,
      emailVerified: true,
      image: null,
    });

    await app.dispose();
    app = await startApi(filename);
    expect((await call('/me', { headers: { cookie: webCookie } })).status).toBe(
      200,
    );
    expect(
      (
        await post('sign-in/email', {
          ...credentials,
          password: 'Wrong-password-123',
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await post('sign-in/email', credentials, {
          origin: 'https://attacker.example',
        })
      ).status,
    ).toBe(403);
    const native = await call('/api/auth/sign-in/email', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'expo-origin': 'tstack://',
        'cf-connecting-ip': '203.0.113.2',
      },
      body: JSON.stringify(credentials),
    });
    expect(native.status).toBe(200);
    const nativeCookie = cookieFrom(native);
    expect(nativeCookie).not.toBe(webCookie);
    expect(
      (await call('/me', { headers: { cookie: nativeCookie } })).status,
    ).toBe(200);
    expect(
      (
        await post(
          'sign-out',
          {},
          { cookie: webCookie, origin: 'https://attacker.example' },
        )
      ).status,
    ).toBe(403);
    const signedOut = await post('sign-out', {}, { cookie: webCookie });
    expect(signedOut.status).toBe(200);
    expect(
      signedOut.headers
        .getSetCookie()
        .some((cookie) => /max-age=0/i.test(cookie)),
    ).toBe(true);
    expect((await call('/me', { headers: { cookie: webCookie } })).status).toBe(
      401,
    );
    expect(
      (await call('/me', { headers: { cookie: nativeCookie } })).status,
    ).toBe(200);

    const database = new DatabaseSync(filename);
    const expiresAt = Date.now() + 3_600_000;
    database
      .prepare('UPDATE session SET updatedAt = ?, expiresAt = ?')
      .run(Date.now() - 2 * 86_400_000, expiresAt);
    const aged = await call('/me', { headers: { cookie: nativeCookie } });
    expect(aged.status).toBe(200);
    expect(aged.headers.getSetCookie()).toEqual([]);
    expect(database.prepare('SELECT expiresAt FROM session').get()).toEqual({
      expiresAt,
    });
    database.prepare('UPDATE session SET expiresAt = ?').run(Date.now() - 1000);
    expect(
      (await call('/me', { headers: { cookie: nativeCookie } })).status,
    ).toBe(401);
    database.exec('DROP TABLE session');
    const unavailable = await call('/me', {
      headers: { cookie: nativeCookie },
    });
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toMatchObject({
      message: 'Storage is unavailable',
    });
    database.close();
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);
