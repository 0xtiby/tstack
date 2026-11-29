import { expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startApi } from './api-process.js';
import { DatabaseSync } from 'node:sqlite';
import { SiweMessage } from 'siwe';
import { privateKeyToAccount } from 'viem/accounts';

const origin = 'http://localhost:3000';
const png = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
    'base64',
  ),
);
const cookies = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');

it('authorizes avatar operations by session owner, limits binary uploads and removes private R2 data on account deletion', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-account-'));
  const filename = join(directory, 'account.sqlite');
  let app = await startApi(filename);
  let requestId = 0;
  const call = (path: string, options?: RequestInit) =>
    app.handler(new Request(`${origin}${path}`, options));
  const post = (path: string, body: unknown, cookie = '') =>
    call(`/api/auth/${path}`, {
      method: 'POST',
      headers: {
        origin,
        cookie,
        'content-type': 'application/json',
        'cf-connecting-ip': `198.51.100.${++requestId}`,
      },
      body: JSON.stringify(body),
    });
  const code = async (email: string, subject = 'Verify your email address') => {
    const messages = await Promise.all(
      (await readdir(`${filename}.emails`)).map(
        async (file) =>
          JSON.parse(
            await readFile(join(`${filename}.emails`, file), 'utf8'),
          ) as { to: string; subject: string; text: string; html: string },
      ),
    );
    const message = messages.reverse().find((message) => message.to === email)!;
    const otp = message.text.match(/\b\d{6}\b/)![0];
    expect(message.subject).toBe(subject);
    for (const body of [message.text, message.html]) {
      expect(body).toContain(subject);
      expect(body).toContain(otp);
    }
    return otp;
  };
  async function signUp(email: string) {
    expect(
      (
        await post('sign-up/email', {
          email,
          name: 'Account Owner',
          password: 'Account-password-123!',
        })
      ).status,
    ).toBe(200);
    expect(
      (await post('email-otp/verify-email', { email, otp: await code(email) }))
        .status,
    ).toBe(200);
    const response = await post('sign-in/email', {
      email,
      password: 'Account-password-123!',
    });
    expect(response.status).toBe(200);
    return cookies(response);
  }
  const upload = (cookie: string, body: Uint8Array, source = origin) =>
    call('/me/avatar', {
      method: 'POST',
      headers: {
        cookie,
        origin: source,
        'content-type': 'application/octet-stream',
      },
      body: new Blob([new Uint8Array(body)]),
    });
  try {
    expect((await upload('', png)).status).toBe(401);
    let alice = await signUp('avatar-alice@example.test');
    const bob = await signUp('avatar-bob@example.test');
    expect(
      (await call('/me/avatar', { headers: { cookie: alice } })).status,
    ).toBe(404);
    expect((await upload(alice, png, 'https://attacker.test')).status).toBe(
      403,
    );
    expect(
      (await upload(alice, new TextEncoder().encode('<svg/>'))).status,
    ).toBe(400);
    expect(
      (await upload(alice, new Uint8Array(2 * 1024 * 1024 + 1))).status,
    ).toBe(400);
    expect((await upload(alice, png)).status).toBe(204);
    const profile = await call('/me', { headers: { cookie: alice } });
    expect(await profile.json()).toMatchObject({
      image: expect.stringContaining('/me/avatar?'),
    });
    expect(profile.headers.getSetCookie()).toEqual([]);
    const image = await call('/me/avatar', { headers: { cookie: alice } });
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/png');
    expect(image.headers.get('cache-control')).toBe('no-store');
    expect(image.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(png);
    await app.dispose();
    app = await startApi(filename);
    const persistedImage = await call('/me/avatar', {
      headers: { cookie: alice },
    });
    expect(persistedImage.status).toBe(200);
    expect(new Uint8Array(await persistedImage.arrayBuffer())).toEqual(png);
    expect(
      (await call('/me/avatar', { headers: { cookie: bob } })).status,
    ).toBe(404);
    const user = (await (
      await call('/me', { headers: { cookie: alice } })
    ).json()) as { id: string };
    expect(
      (await post('update-user', { name: 'Alice Updated' }, alice)).status,
    ).toBe(200);
    expect(
      await (await call('/me', { headers: { cookie: alice } })).json(),
    ).toMatchObject({ name: 'Alice Updated' });
    expect(
      (
        await post(
          'email-otp/request-email-change',
          { newEmail: 'alice-new@example.test' },
          alice,
        )
      ).status,
    ).toBe(200);
    expect(
      await (await call('/me', { headers: { cookie: alice } })).json(),
    ).toMatchObject({ email: 'avatar-alice@example.test' });
    expect(
      (
        await post(
          'email-otp/change-email',
          { newEmail: 'alice-new@example.test', otp: 'wrong' },
          alice,
        )
      ).status,
    ).toBe(400);
    const otp = await code(
      'alice-new@example.test',
      'Confirm your email change',
    );
    expect(
      (
        await post(
          'email-otp/change-email',
          { newEmail: 'alice-new@example.test', otp },
          bob,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await post(
          'email-otp/change-email',
          { newEmail: 'alice-new@example.test', otp },
          alice,
        )
      ).status,
    ).toBe(200);
    expect(
      await (await call('/me', { headers: { cookie: alice } })).json(),
    ).toMatchObject({ email: 'alice-new@example.test', emailVerified: true });
    expect(
      (
        await post(
          'email-otp/change-email',
          { newEmail: 'alice-new@example.test', otp },
          alice,
        )
      ).status,
    ).toBe(400);
    const secondSession = cookies(
      await post('sign-in/email', {
        email: 'alice-new@example.test',
        password: 'Account-password-123!',
      }),
    );
    expect(
      (
        await post(
          'change-password',
          {
            currentPassword: 'wrong',
            newPassword: 'Changed-password-987!',
            revokeOtherSessions: true,
          },
          alice,
        )
      ).status,
    ).toBe(400);
    expect(
      (await call('/me', { headers: { cookie: secondSession } })).status,
    ).toBe(200);
    const changed = await post(
      'change-password',
      {
        currentPassword: 'Account-password-123!',
        newPassword: 'Changed-password-987!',
        revokeOtherSessions: true,
      },
      alice,
    );
    expect(changed.status).toBe(200);
    alice = cookies(changed);
    expect(
      (await call('/me', { headers: { cookie: secondSession } })).status,
    ).toBe(401);
    expect(
      (
        await post('sign-in/email', {
          email: 'alice-new@example.test',
          password: 'Account-password-123!',
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await post('sign-in/email', {
          email: 'alice-new@example.test',
          password: 'Changed-password-987!',
        })
      ).status,
    ).toBe(200);
    expect(
      (await post('delete-user', { password: 'wrong' }, alice)).status,
    ).toBe(400);
    expect(
      (await call('/me/avatar', { headers: { cookie: alice } })).status,
    ).toBe(200);
    // Missing provider credentials must not treat commercial references as an
    // untouched starter, even if they belong to another environment.
    const commercial = new DatabaseSync(filename);
    try {
      for (const environment of ['sandbox', 'production']) {
        commercial
          .prepare(
            'INSERT INTO billing_subscriptions VALUES (?, ?, ?, ?, ?, ?)',
          )
          .run(
            environment,
            'retained-reference',
            user.id,
            'retained-customer',
            '2026-01-01T00:00:00Z',
            JSON.stringify({
              id: 'retained-reference',
              offerId: null,
              revisionId: null,
              status: 'canceled',
              amount: 1900,
              currency: 'usd',
              interval: 'month',
              currentPeriodStart: '2026-01-01T00:00:00Z',
              currentPeriodEnd: '2026-02-01T00:00:00Z',
              cancelAtPeriodEnd: true,
              endedAt: '2026-02-01T00:00:00Z',
              entitlements: [],
              access: false,
            }),
          );
        expect(
          (
            await post(
              'delete-user',
              { password: 'Changed-password-987!' },
              alice,
            )
          ).status,
        ).toBe(503);
        expect(
          (await call('/me/avatar', { headers: { cookie: alice } })).status,
        ).toBe(200);
        commercial
          .prepare('DELETE FROM billing_subscriptions WHERE user_id = ?')
          .run(user.id);
      }
    } finally {
      commercial.close();
    }
    expect(
      (await post('delete-user', { password: 'Changed-password-987!' }, alice))
        .status,
    ).toBe(200);
    expect((await call('/me', { headers: { cookie: alice } })).status).toBe(
      401,
    );
    expect(
      (await call('/me/avatar', { headers: { cookie: alice } })).status,
    ).toBe(401);
    expect((await call('/me', { headers: { cookie: bob } })).status).toBe(200);
    const database = new DatabaseSync(filename);
    try {
      for (const table of ['user', 'account', 'session'])
        expect(
          database
            .prepare(
              `SELECT count(*) AS count FROM ${table} WHERE ${table === 'user' ? 'id' : 'userId'} = ?`,
            )
            .get(user.id)?.count,
        ).toBe(0);
    } finally {
      database.close();
    }
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);

it('requires a fresh wallet proof for deletion without a mailbox or password', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tstack-wallet-account-'));
  const filename = join(directory, 'account.sqlite');
  const app = await startApi(filename);
  let sequence = 0;
  const post = (path: string, body: unknown, cookie = '') =>
    app.handler(
      new Request(`${origin}/api/auth/${path}`, {
        method: 'POST',
        headers: {
          origin,
          cookie,
          'content-type': 'application/json',
          'cf-connecting-ip': `192.0.2.${++sequence}`,
        },
        body: JSON.stringify(body),
      }),
    );
  const wallet = privateKeyToAccount(`0x${'78'.repeat(32)}`);
  async function signIn() {
    const { nonce } = (await (await post('siwe/nonce', {})).json()) as {
      nonce: string;
    };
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
    expect(response.status).toBe(200);
    return cookies(response);
  }
  try {
    const stale = await signIn();
    const profile = (await (
      await app.handler(
        new Request(`${origin}/me`, { headers: { cookie: stale } }),
      )
    ).json()) as { id: string; email: string };
    expect(profile.email).toBe('');
    const database = new DatabaseSync(filename);
    try {
      database
        .prepare('UPDATE session SET createdAt = ?')
        .run(Date.now() - 301_000);
    } finally {
      database.close();
    }
    expect((await post('delete-user', {}, stale)).status).toBe(400);
    const fresh = await signIn();
    expect((await post('delete-user', {}, fresh)).status).toBe(200);
    expect(
      (
        await app.handler(
          new Request(`${origin}/me`, { headers: { cookie: stale } }),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await app.handler(
          new Request(`${origin}/me`, { headers: { cookie: fresh } }),
        )
      ).status,
    ).toBe(401);
    const deleted = new DatabaseSync(filename);
    try {
      for (const table of ['user', 'account', 'session', 'walletAddress'])
        expect(
          deleted
            .prepare(
              `SELECT count(*) AS count FROM ${table} WHERE ${table === 'user' ? 'id' : 'userId'} = ?`,
            )
            .get(profile.id)?.count,
        ).toBe(0);
    } finally {
      deleted.close();
    }
    const replacement = await signIn();
    const recreated = await app.handler(
      new Request(`${origin}/me`, { headers: { cookie: replacement } }),
    );
    expect(recreated.status).toBe(200);
    expect((await recreated.json()).id).not.toBe(profile.id);
    expect(await readdir(`${filename}.emails`).catch(() => [])).toEqual([]);
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
});
