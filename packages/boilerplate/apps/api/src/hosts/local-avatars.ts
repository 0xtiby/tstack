import { Effect, Layer } from 'effect';
import { Miniflare } from 'miniflare';
import { mkdir } from 'node:fs/promises';
import { AvatarStore, avatarStore } from '../features/account/avatar-store.js';

// Local-only workerd R2, never Alchemy dev/plan or remote storage. The Bun
// entrypoint owns this scope; Worker bundles never import this host module.
export const localAvatars = (directory: string) =>
  Layer.effect(
    AvatarStore,
    Effect.gen(function* () {
      yield* Effect.promise(() =>
        mkdir(directory, { recursive: true, mode: 0o700 }),
      );
      const runtime = yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new Miniflare({
              resourcePersistencePath: directory,
              telemetry: { enabled: false },
              workers: [
                {
                  config: {
                    name: 'local-avatars',
                    compatibilityDate: '2026-10-26',
                    manifest: {
                      mainModule: 'worker.mjs',
                      modules: {
                        'worker.mjs': {
                          type: 'esm',
                          contents: 'export default {}',
                        },
                      },
                    },
                    env: { AVATARS: { type: 'r2', name: 'local-avatars' } },
                  },
                },
              ],
            }),
        ),
        (runtime) => Effect.promise(() => runtime.dispose()),
      );
      return avatarStore(
        yield* Effect.promise(() => runtime.getR2Bucket('AVATARS')),
      );
    }),
  );
