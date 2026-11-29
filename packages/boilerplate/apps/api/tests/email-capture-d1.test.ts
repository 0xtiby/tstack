import { expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Miniflare, Response as WorkerResponse } from 'miniflare';

const execute = promisify(execFile);
it('enforces challenges, exact origin/hostname/action, failures and atomic quota in real workerd/D1 offline', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'capture-d1-'));
  let runtime: Miniflare | undefined;
  let outboundCalls = 0;
  try {
    const bundle = join(directory, 'worker.mjs');
    await execute('bun', [
      'build',
      'tests/fixtures/email-capture-worker.ts',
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
    const options = {
      workers: [
        {
          dev: {
            outboundService: {
              type: 'fetcher',
              async handler(request) {
                outboundCalls++;
                expect(request.url).toBe(
                  'https://challenges.cloudflare.com/turnstile/v0/siteverify',
                );
                const body = (await request.json()) as {
                  secret: string;
                  response: string;
                  remoteip?: string;
                };
                expect(body.secret).toBe('offline-project-secret');
                expect(body.remoteip).toBeUndefined();
                if (body.response === 'network')
                  throw new Error('Offline provider failure');
                if (body.response === 'unavailable')
                  return new WorkerResponse('', { status: 503 });
                if (body.response === 'malformed')
                  return new WorkerResponse('{');
                return new WorkerResponse(
                  JSON.stringify(
                    body.response === 'rejected'
                      ? {
                          success: false,
                          'error-codes': ['invalid-input-response'],
                        }
                      : body.response === 'expired'
                        ? {
                            success: false,
                            'error-codes': ['timeout-or-duplicate'],
                          }
                        : body.response === 'internal'
                          ? {
                              success: false,
                              'error-codes': ['internal-error'],
                            }
                          : {
                              success: true,
                              hostname:
                                body.response === 'hostname'
                                  ? 'evil.test'
                                  : 'site.example.test',
                              action:
                                body.response === 'action'
                                  ? 'login'
                                  : 'email_capture',
                            },
                  ),
                  { headers: { 'content-type': 'application/json' } },
                );
              },
            },
          },
          config: {
            name: 'capture',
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
              DB: { type: 'd1', id: 'capture-test' },
              CONFIG: {
                type: 'text',
                value: JSON.stringify({
                  EMAIL_CAPTURE_ORIGIN: 'https://site.example.test',
                  TURNSTILE_SECRET_KEY: 'offline-project-secret',
                  TURNSTILE_HOSTNAME: 'site.example.test',
                  EMAIL_CAPTURE_LIMIT: '4',
                }),
              },
            },
          },
        },
      ],
    } satisfies ConstructorParameters<typeof Miniflare>[0];
    runtime = new Miniflare(options);
    let database = await runtime.getD1Database('DB');
    for (const statement of (
      await readFile('migrations/0003_email_capture.sql', 'utf8')
    )
      .split(';')
      .filter((value) => value.trim()))
      await database.prepare(statement).run();
    const count = async () =>
      database.prepare('SELECT COUNT(*) AS count FROM email_captures').first();
    const post = (
      token?: string,
      overrides = {},
      origin = 'https://site.example.test',
      headers = {},
    ) =>
      runtime!.dispatchFetch('https://api.example.test/public/email-captures', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json', ...headers },
        body: JSON.stringify({
          email: 'visitor@example.test',
          consent: true,
          source: 'website',
          consentVersion: 'updates-v1',
          turnstileToken: token,
          ...overrides,
        }),
      });
    for (const [token, expected] of [
      [undefined, 422],
      ['rejected', 422],
      ['expired', 422],
      ['hostname', 422],
      ['action', 422],
      ['internal', 503],
      ['unavailable', 503],
      ['malformed', 503],
      ['network', 503],
    ] as const) {
      await database.prepare('DELETE FROM email_capture_quota').run();
      const response = await post(token);
      expect(response.status, String(token)).toBe(expected);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('access-control-allow-origin')).toBe(
        'https://site.example.test',
      );
      expect(await count()).toEqual({ count: 0 });
    }
    const callsBeforeOrigin = outboundCalls;
    expect((await post('valid', {}, 'https://evil.test')).status).toBe(403);
    expect((await post('valid', { consent: false })).status).toBe(400);
    expect((await post('valid', { email: 'invalid' })).status).toBe(400);
    expect((await post('valid', { source: '__proto__' })).status).toBe(400);
    expect(outboundCalls).toBe(callsBeforeOrigin);
    expect(await count()).toEqual({ count: 0 });
    await database.prepare('DELETE FROM email_capture_quota').run();
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        post('valid', {}, undefined, {
          'cf-connecting-ip': `192.0.2.${i}`,
          'x-forwarded-for': `192.0.2.${i}`,
        }),
      ),
    );
    expect(results.filter((response) => response.status === 200)).toHaveLength(
      4,
    );
    expect(results.filter((response) => response.status === 429)).toHaveLength(
      2,
    );
    for (const response of results.filter((item) => item.status === 200))
      expect(await response.json()).toEqual({ accepted: true });
    expect(await count()).toEqual({ count: 1 });
    expect(
      await database
        .prepare(
          'SELECT email, verified, purpose, consent_text FROM email_captures',
        )
        .first(),
    ).toEqual({
      email: 'visitor@example.test',
      verified: 0,
      purpose: 'Product updates',
      consent_text: 'I agree to receive product updates by email.',
    });
    const callsAtQuota = outboundCalls;
    expect(
      (await post('valid', { email: 'not-stored@example.test' })).status,
    ).toBe(429);
    expect(outboundCalls).toBe(callsAtQuota);
    expect(await count()).toEqual({ count: 1 });
    await database
      .prepare('UPDATE email_capture_quota SET window_start = unixepoch() - 61')
      .run();
    expect(
      (await post('valid', { email: 'next-window@example.test' })).status,
    ).toBe(200);
    expect(await count()).toEqual({ count: 2 });
    const configured = options.workers[0].config.env.CONFIG.value;
    const config = JSON.parse(configured) as Record<string, string>;
    const callsBeforeConfigurationFailure = outboundCalls;
    for (const override of [
      {
        EMAIL_CAPTURE_PROTECTION: 'test',
        TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
      },
      {
        EMAIL_CAPTURE_PROTECTION: 'managed',
        TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
      },
      { EMAIL_CAPTURE_PROTECTION: 'managed', TURNSTILE_SECRET_KEY: '' },
    ]) {
      options.workers[0].config.env.CONFIG.value = JSON.stringify({
        ...config,
        ...override,
      });
      await runtime.setOptions(options);
      database = await runtime.getD1Database('DB');
      expect(
        (await post('valid', { email: 'config-rejected@example.test' })).status,
      ).toBe(503);
      expect(await count()).toEqual({ count: 2 });
    }
    expect(outboundCalls).toBe(callsBeforeConfigurationFailure);
    options.workers[0].config.env.CONFIG.value = configured;
    await runtime.setOptions(options);
    database = await runtime.getD1Database('DB');
    await database.prepare('DROP TABLE email_captures').run();
    expect((await post('valid')).status).toBe(503);
  } finally {
    await runtime?.dispose();
    await rm(directory, { recursive: true, force: true });
  }
}, 60_000);
