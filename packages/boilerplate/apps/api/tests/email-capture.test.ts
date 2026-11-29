import { expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { startApi } from './api-process.js';

it('captures explicit consent without verifying an email or creating an account', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'capture-'));
  const filename = join(directory, 'capture.sqlite');
  const app = await startApi(filename, {
    EMAIL_CAPTURE_PROTECTION: 'disabled',
    EMAIL_CAPTURE_LIMIT: '5',
  });
  try {
    const payload = {
      email: 'Visitor@Example.test',
      consent: true,
      source: 'website',
      consentVersion: 'updates-v1',
    };
    const post = (
      body: unknown = payload,
      origin = 'http://localhost:4323',
      extra = {},
    ) =>
      app.handler(
        new Request('http://api.test/public/email-captures', {
          method: 'POST',
          headers: { origin, 'content-type': 'application/json', ...extra },
          body: JSON.stringify(body),
        }),
      );
    for (const body of [
      { ...payload, email: 'invalid' },
      { ...payload, consent: false },
      { ...payload, consent: undefined },
      { ...payload, source: 'arbitrary' },
      { ...payload, consentVersion: 'old' },
      { ...payload, turnstileToken: 'x'.repeat(2049) },
    ]) {
      expect((await post(body)).status).toBe(400);
    }
    expect((await post({ ...payload, padding: 'x'.repeat(9000) })).status).toBe(
      413,
    );
    expect((await post(payload, 'https://attacker.test')).status).toBe(403);
    expect((await post(payload, '')).status).toBe(403);
    const before = new DatabaseSync(filename);
    expect(
      before.prepare('SELECT COUNT(*) AS count FROM email_captures').get(),
    ).toEqual({ count: 0 });
    before.close();
    const preflight = await app.handler(
      new Request('http://api.test/public/email-captures', {
        method: 'OPTIONS',
        headers: {
          origin: 'http://localhost:4323',
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'content-type',
        },
      }),
    );
    expect(preflight.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:4323',
    );
    expect(
      preflight.headers.get('access-control-allow-credentials'),
    ).toBeNull();
    for (const path of ['/me', '/api/auth/get-session', '/billing/catalog']) {
      const response = await app.handler(
        new Request(`http://api.test${path}`, {
          headers: { origin: 'http://localhost:4323' },
        }),
      );
      expect(response.headers.get('access-control-allow-origin')).not.toBe(
        'http://localhost:4323',
      );
    }
    const response = await post();
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe(
      'http://localhost:4323',
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ accepted: true });
    const duplicates = await Promise.all(
      Array.from({ length: 3 }, () =>
        post({ ...payload, email: payload.email.toLowerCase() }),
      ),
    );
    for (const duplicate of duplicates) {
      expect(duplicate.status).toBe(200);
      expect(await duplicate.json()).toEqual({ accepted: true });
    }
    expect((await post()).status).toBe(200);
    expect(
      (
        await post({ ...payload, email: 'blocked@example.test' }, undefined, {
          'x-forwarded-for': '1.2.3.4',
          'cf-connecting-ip': '9.8.7.6',
        })
      ).status,
    ).toBe(429);
    const database = new DatabaseSync(filename);
    try {
      expect(
        database
          .prepare(
            'SELECT email, source, consent_version, consent_text, verified FROM email_captures',
          )
          .all(),
      ).toEqual([
        {
          email: 'visitor@example.test',
          source: 'website',
          consent_version: 'updates-v1',
          consent_text: 'I agree to receive product updates by email.',
          verified: 0,
        },
      ]);
      expect(
        database.prepare('SELECT COUNT(*) AS count FROM user').get(),
      ).toEqual({ count: 0 });
    } finally {
      database.close();
    }
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);

it('fails closed without managed Turnstile configuration', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'capture-config-'));
  const filename = join(directory, 'capture.sqlite');
  const app = await startApi(filename, {
    EMAIL_CAPTURE_PROTECTION: 'managed',
    TURNSTILE_SECRET_KEY: '',
  });
  try {
    const response = await app.handler(
      new Request('http://api.test/public/email-captures', {
        method: 'POST',
        headers: {
          origin: 'http://localhost:4323',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          email: 'visitor@example.test',
          consent: true,
          source: 'website',
          consentVersion: 'updates-v1',
        }),
      }),
    );
    expect(response.status).toBe(503);
    const database = new DatabaseSync(filename);
    expect(
      database.prepare('SELECT COUNT(*) AS count FROM email_captures').get(),
    ).toEqual({ count: 0 });
    database.close();
  } finally {
    await app.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);
