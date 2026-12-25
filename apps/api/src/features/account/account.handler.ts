import * as Effect from "effect/Effect";
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder";
import * as HttpApiError from "effect/http-api/HttpApiError";
import { Api } from "../../api.ts";
import { Auth } from "../auth/auth.service.ts";

export const AccountHandlers = HttpApiBuilder.group(
  Api,
  "account",
  (handlers) =>
    Effect.gen(function* () {
      const auth = yield* Auth;
      return handlers.handle("getCurrent", ({ request }) =>
        Effect.gen(function* () {
          const principal = yield* auth
            .principal(new Headers(request.headers))
            .pipe(
              Effect.mapError(() => new HttpApiError.ServiceUnavailable({})),
            );
          if (!principal) return yield* new HttpApiError.Unauthorized({});
          return principal;
        }),
      );
    }),
);
