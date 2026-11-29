import { Effect } from 'effect';
import { Miniflare } from 'miniflare';
import { expect, it } from 'vitest';
import { avatarStore } from './avatar-store.js';

it('maps simulated R2 failures to a retryable error without exposing provider details', async () => {
  const unavailable = () =>
    Promise.reject(new Error('private provider detail'));
  const store = avatarStore({
    head: unavailable,
    get: unavailable,
    put: unavailable,
    delete: unavailable,
  });
  for (const operation of [
    store.image('alice'),
    store.get('alice'),
    store.delete('alice'),
  ]) {
    await expect(Effect.runPromise(operation)).rejects.toMatchObject({
      _tag: 'StorageUnavailable',
      message: 'Avatar storage is unavailable',
    });
  }
});

// A complete 1×1 PNG; metadata and filename are deliberately not trusted.
const png = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
    'base64',
  ),
);

it('stores and replaces private avatars in local R2, isolated by owner, and deletes idempotently', async () => {
  const runtime = new Miniflare({
    workers: [
      {
        config: {
          name: 'avatars',
          compatibilityDate: '2026-10-26',
          manifest: {
            mainModule: 'worker.mjs',
            modules: {
              'worker.mjs': {
                type: 'esm',
                contents:
                  'export default { fetch() { return new Response("unused") } }',
              },
            },
          },
          env: { AVATARS: { type: 'r2', name: 'local-test-avatars' } },
        },
      },
    ],
  });
  try {
    const bucket = await runtime.getR2Bucket('AVATARS');
    const store = avatarStore(bucket);
    expect(await Effect.runPromise(store.get('alice'))).toBeNull();
    await Effect.runPromise(store.put('alice', png));
    const image = await Effect.runPromise(store.get('alice'));
    expect(image?.contentType).toBe('image/png');
    expect(image?.bytes).toEqual(png);
    expect(await Effect.runPromise(store.get('bob'))).toBeNull();
    await Effect.runPromise(store.put('alice', png));
    expect((await bucket.list()).objects).toHaveLength(1);
    await Effect.runPromise(store.delete('bob'));
    expect(await Effect.runPromise(store.get('alice'))).not.toBeNull();
    await Effect.runPromise(store.delete('alice'));
    await Effect.runPromise(store.delete('alice'));
    expect((await bucket.list()).objects).toEqual([]);
  } finally {
    await runtime.dispose();
  }
});

it('rejects empty, unsupported, spoofed and oversized images before touching R2', async () => {
  const runtime = new Miniflare({
    workers: [
      {
        config: {
          name: 'avatars',
          compatibilityDate: '2026-10-26',
          manifest: {
            mainModule: 'worker.mjs',
            modules: {
              'worker.mjs': { type: 'esm', contents: 'export default {}' },
            },
          },
          env: { AVATARS: { type: 'r2', name: 'local-test-validation' } },
        },
      },
    ],
  });
  try {
    const bucket = await runtime.getR2Bucket('AVATARS');
    const store = avatarStore(bucket);
    for (const bytes of [
      new Uint8Array(),
      new TextEncoder().encode('<svg onload="alert(1)"/>'),
      new Uint8Array([137, 80, 78, 71]),
      new Uint8Array(2 * 1024 * 1024 + 1),
    ]) {
      await expect(
        Effect.runPromise(store.put('alice', bytes)),
      ).rejects.toMatchObject({ _tag: 'InvalidAvatar' });
    }
    expect((await bucket.list()).objects).toEqual([]);
  } finally {
    await runtime.dispose();
  }
});
