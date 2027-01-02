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
    HttpRouter.add("GET", "/api/auth/callback/google", handle),
    HttpRouter.add("POST", "/api/auth/sign-up/email", handle),
    HttpRouter.add("POST", "/api/auth/sign-in/email", handle),
    HttpRouter.add("POST", "/api/auth/sign-in/social", handle),
    HttpRouter.add("GET", "/api/auth/list-accounts", handle),
    HttpRouter.add("POST", "/api/auth/link-social", handle),
    HttpRouter.add("POST", "/api/auth/unlink-account", handle),
    HttpRouter.add("GET", "/api/auth/expo-authorization-proxy", handle),
    HttpRouter.add("POST", "/api/auth/mobile/exchange", handle),
    HttpRouter.add("POST", "/api/auth/callback/apple", handle),
    HttpRouter.add("GET", "/api/auth/callback/apple", handle),
    HttpRouter.add(
      "POST",
      "/api/auth/email-otp/request-password-reset",
      handle,
    ),
    HttpRouter.add("POST", "/api/auth/email-otp/reset-password", handle),
    HttpRouter.add("POST", "/api/auth/change-password", handle),
    HttpRouter.add("POST", "/api/auth/email-otp/verify-email", handle),
    HttpRouter.add("GET", "/.well-known/oauth-protected-resource/mcp", handle),
    HttpRouter.add(
      "GET",
      "/.well-known/oauth-authorization-server/api/auth",
      handle,
    ),
    HttpRouter.add(
      "GET",
      "/api/auth/.well-known/oauth-authorization-server",
      handle,
    ),
    HttpRouter.add("GET", "/api/auth/jwks", handle),
    HttpRouter.add("POST", "/api/auth/device/code", handle),
    HttpRouter.add("GET", "/api/auth/device", handle),
    HttpRouter.add("POST", "/api/auth/device/approve", handle),
    HttpRouter.add("POST", "/api/auth/device/deny", handle),
    HttpRouter.add("GET", "/api/auth/oauth2/authorize", handle),
    HttpRouter.add("POST", "/api/auth/oauth2/public-client-prelogin", handle),
    HttpRouter.add("POST", "/api/auth/oauth2/consent", handle),
    HttpRouter.add("POST", "/api/auth/oauth2/register", handle),
    HttpRouter.add("POST", "/api/auth/oauth2/token", handle),
    HttpRouter.add("POST", "/api/auth/oauth2/revoke", handle),
    HttpRouter.add("POST", "/api/auth/email-otp/send-verification-otp", handle),
    HttpRouter.add("POST", "/api/auth/email-otp/request-email-change", handle),
    HttpRouter.add("POST", "/api/auth/email-otp/change-email", handle),
    HttpRouter.add("POST", "/api/auth/sign-in/email-otp", handle),
    HttpRouter.add("POST", "/api/auth/update-user", handle),
    HttpRouter.add("POST", "/api/auth/delete-user", handle),
    HttpRouter.add("POST", "/api/auth/sign-out", handle),
    HttpRouter.add("GET", "/api/auth/get-session", handle),
    HttpRouter.add("GET", "/api/auth/list-sessions", handle),
    HttpRouter.add("POST", "/api/auth/revoke-session", handle),
    HttpRouter.add("POST", "/api/auth/revoke-other-sessions", handle),
  );
};
