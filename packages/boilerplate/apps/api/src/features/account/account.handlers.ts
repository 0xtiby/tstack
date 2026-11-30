import { ByteSize, Effect } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { HttpServerRequest, HttpServerResponse } from 'effect/http';
import { Api } from '../../contract.js';
import { AvatarNotFound, InvalidAvatar, User } from './account.schema.js';
import { AvatarStore, MAX_AVATAR_BYTES } from './avatar-store.js';
import { authenticatedAccess } from '../../lib/auth-access.js';

export const AccountHandlers = HttpApiBuilder.group(
  Api,
  'account',
  Effect.fnUntraced(function* (handlers) {
    const avatars = yield* AvatarStore;
    const { currentUser, checkOrigin } = yield* authenticatedAccess;
    return handlers
      .handle('me', () =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          return new User({ ...user, image: yield* avatars.image(user.id) });
        }),
      )
      .handleRaw('getAvatar', () =>
        Effect.gen(function* () {
          const user = yield* currentUser;
          const image = yield* avatars.get(user.id);
          if (!image)
            return yield* new AvatarNotFound({ message: 'No custom avatar' });
          return HttpServerResponse.uint8Array(image.bytes, {
            headers: {
              'content-type': image.contentType,
              'cache-control': 'no-store',
              'x-content-type-options': 'nosniff',
            },
          });
        }),
      )
      .handleRaw(
        'uploadAvatar',
        () =>
          Effect.gen(function* () {
            const user = yield* currentUser;
            yield* checkOrigin;
            const request = yield* HttpServerRequest.HttpServerRequest;
            if (request.headers['content-type'] !== 'application/octet-stream')
              return yield* new InvalidAvatar({
                message: 'Send the image as application/octet-stream',
              });
            const buffer = yield* request.arrayBuffer.pipe(
              Effect.provideService(
                HttpServerRequest.MaxBodySize,
                ByteSize.bytes(MAX_AVATAR_BYTES),
              ),
              Effect.mapError(
                () =>
                  new InvalidAvatar({
                    message: 'Choose an image up to 2 MiB.',
                  }),
              ),
            );
            yield* avatars.put(user.id, new Uint8Array(buffer));
            // If deletion won the race, never leave a newly uploaded orphan.
            yield* currentUser.pipe(
              Effect.catchTag('Unauthorized', (error) =>
                avatars
                  .delete(user.id)
                  .pipe(Effect.andThen(Effect.fail(error))),
              ),
            );
          }),
        { uninterruptible: true },
      )
      .handleRaw(
        'removeAvatar',
        () =>
          Effect.gen(function* () {
            const user = yield* currentUser;
            yield* checkOrigin;
            yield* avatars.delete(user.id);
          }),
        { uninterruptible: true },
      );
  }),
);
