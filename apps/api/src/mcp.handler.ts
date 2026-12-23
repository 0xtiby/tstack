import * as Effect from "effect/Effect";
import { HttpServerError } from "effect/http/HttpServerError";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { en } from "./i18n/en.ts";
import { Mcp } from "./mcp.service.ts";

export const McpHandler = Effect.gen(function* () {
  const incoming = yield* HttpServerRequest.HttpServerRequest;
  const request = yield* HttpServerRequest.toWeb(incoming).pipe(
    Effect.mapError((reason) => new HttpServerError({ reason })),
  );
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (origin !== null && origin !== url.origin) {
    return HttpServerResponse.text(en.http.forbidden, { status: 403 });
  }
  if (request.method !== "POST") {
    return HttpServerResponse.text(en.http.methodNotAllowed, {
      status: 405,
      headers: { Allow: "POST" },
    });
  }
  const mcp = yield* Mcp;
  return HttpServerResponse.fromWeb(yield* mcp.handle(request));
}).pipe(
  Effect.interruptible,
  Effect.tapDefect((defect) => Effect.logError("MCP handler failed", defect)),
);
