import { Context, Effect } from 'effect';
import { StorageUnavailable } from '../../lib/http-errors.js';
import { InvalidAvatar } from './account.schema.js';

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export class AvatarStore extends Context.Service<
  AvatarStore,
  ReturnType<typeof avatarStore>
>()('api/AvatarStore') {}

// Only the R2 operations this capability uses; portable across workerd and
// Miniflare's RPC proxy without leaking their incompatible overloads.
export function avatarStore(bucket: {
  head(key: string): Promise<{ version: string } | null>;
  get(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>;
    httpMetadata?: { contentType?: string };
  } | null>;
  put(
    key: string,
    bytes: Uint8Array,
    options: {
      httpMetadata: { contentType: string; cacheControl: string };
    },
  ): Promise<unknown>;
  delete(key: string): Promise<void>;
}) {
  // One private object per account. No caller-controlled filename, URL or owner.
  const key = (userId: string) => `avatars/${encodeURIComponent(userId)}`;
  const unavailable = () =>
    new StorageUnavailable({ message: 'Avatar storage is unavailable' });
  return {
    image: (userId: string) =>
      Effect.tryPromise({
        async try() {
          const object = await bucket.head(key(userId));
          return object
            ? `/me/avatar?v=${encodeURIComponent(object.version)}`
            : null;
        },
        catch: unavailable,
      }),
    get: (userId: string) =>
      Effect.tryPromise({
        async try() {
          const object = await bucket.get(key(userId));
          return object
            ? {
                bytes: new Uint8Array(await object.arrayBuffer()),
                contentType:
                  object.httpMetadata?.contentType ??
                  'application/octet-stream',
              }
            : null;
        },
        catch: unavailable,
      }),
    put: Effect.fnUntraced(function* (userId: string, bytes: Uint8Array) {
      if (!bytes.length || bytes.length > MAX_AVATAR_BYTES)
        return yield* new InvalidAvatar({
          message: 'Choose an image up to 2 MiB.',
        });
      // Detect raster signatures, never trust a MIME type or allow active SVG.
      // This is format validation, not a complete image decoder/transcoder.
      const starts = (...signature: number[]) =>
        signature.every((value, index) => bytes[index] === value);
      const contentType =
        bytes.length >= 24 && starts(137, 80, 78, 71, 13, 10, 26, 10)
          ? 'image/png'
          : bytes.length >= 4 &&
              starts(255, 216, 255) &&
              bytes.at(-2) === 255 &&
              bytes.at(-1) === 217
            ? 'image/jpeg'
            : bytes.length >= 16 &&
                starts(82, 73, 70, 70) &&
                new TextDecoder().decode(bytes.subarray(8, 12)) === 'WEBP'
              ? 'image/webp'
              : null;
      if (!contentType)
        return yield* new InvalidAvatar({
          message: 'Choose a PNG, JPEG or WebP image.',
        });
      yield* Effect.tryPromise({
        try: () =>
          bucket.put(key(userId), bytes, {
            httpMetadata: { contentType, cacheControl: 'private, no-store' },
          }),
        catch: unavailable,
      });
    }),
    delete: (userId: string) =>
      Effect.tryPromise({
        try: () => bucket.delete(key(userId)),
        catch: unavailable,
      }),
  };
}
