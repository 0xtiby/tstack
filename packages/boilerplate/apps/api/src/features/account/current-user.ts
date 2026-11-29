import { Effect } from 'effect';
import { RuntimeContext } from 'alchemy';
import { HttpServerRequest } from 'effect/http';
import { Auth } from '../../lib/auth.js';
import { StorageUnavailable } from '../../lib/http-errors.js';
import { Forbidden, Unauthorized } from './account.schema.js';

export const accountAccess = Effect.gen(function* () {
  const auth = yield* Auth;
  const currentUser = Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const session = yield* auth.api
      .getSession({
        headers: new Headers(request.headers),
        query: { disableCookieCache: true, disableRefresh: true },
      })
      .pipe(
        Effect.provide(RuntimeContext.phantom),
        Effect.mapError(
          () => new StorageUnavailable({ message: 'Storage is unavailable' }),
        ),
        Effect.catchDefect(() =>
          Effect.fail(
            new StorageUnavailable({ message: 'Storage is unavailable' }),
          ),
        ),
      );
    if (!session)
      return yield* new Unauthorized({ message: 'Sign in to continue' });
    if (!session.user.emailVerified) {
      const accounts = yield* auth.auth.pipe(
        Effect.provide(RuntimeContext.phantom),
        Effect.flatMap((instance) =>
          Effect.tryPromise(async () =>
            (await instance.$context).internalAdapter.findAccounts(
              session.user.id,
            ),
          ),
        ),
        Effect.mapError(
          () => new StorageUnavailable({ message: 'Storage is unavailable' }),
        ),
        Effect.catchDefect(() =>
          Effect.fail(
            new StorageUnavailable({ message: 'Storage is unavailable' }),
          ),
        ),
      );
      if (
        !accounts.some((account) =>
          ['siwe', 'github', 'twitter'].includes(account.providerId),
        ) ||
        accounts.some((account) => account.providerId === 'credential')
      )
        return yield* new Unauthorized({
          message: 'Verify your email to continue',
        });
    }
    return {
      ...session.user,
      email: session.user.emailVerified ? session.user.email : '',
    };
  });

  const checkOrigin = Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const origin = request.headers.origin;
    const instance = yield* auth.auth.pipe(
      Effect.provide(RuntimeContext.phantom),
    );
    const context = yield* Effect.promise(() => instance.$context);
    if (
      origin
        ? !context.isTrustedOrigin(origin)
        : !!request.headers['sec-fetch-site']
    )
      return yield* new Forbidden({ message: 'Untrusted request origin' });
  });
  return { currentUser, checkOrigin };
});
