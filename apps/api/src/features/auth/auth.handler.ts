import * as Effect from "effect/Effect";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import * as Layer from "effect/Layer";
import type { Auth } from "./auth.service.ts";

export const authHandlers = (
  auth: Auth["Service"],
  origins: readonly string[],
) => {
  const handle = Effect.gen(function* () {
    const request = yield* HttpServerRequest.toWeb(
      yield* HttpServerRequest.HttpServerRequest,
    );
    return HttpServerResponse.fromWeb(yield* auth.handle(request, origins));
  }).pipe(
    Effect.orElseSucceed(() => HttpServerResponse.empty({ status: 400 })),
  );
  return Layer.mergeAll(
    HttpRouter.add("POST", "/api/auth/sign-up/email", handle),
    HttpRouter.add("POST", "/api/auth/sign-in/email", handle),
    HttpRouter.add("POST", "/api/auth/email-otp/verify-email", handle),
    HttpRouter.add("POST", "/api/auth/email-otp/send-verification-otp", handle),
    HttpRouter.add("POST", "/api/auth/email-otp/request-email-change", handle),
    HttpRouter.add("POST", "/api/auth/email-otp/change-email", handle),
    HttpRouter.add("POST", "/api/auth/sign-in/email-otp", handle),
    HttpRouter.add("POST", "/api/auth/update-user", handle),
    HttpRouter.add("POST", "/api/auth/sign-out", handle),
    HttpRouter.add("GET", "/api/auth/get-session", handle),
    HttpRouter.add("GET", "/api/auth/list-sessions", handle),
    HttpRouter.add("POST", "/api/auth/revoke-session", handle),
    HttpRouter.add("POST", "/api/auth/revoke-other-sessions", handle),
  );
};
