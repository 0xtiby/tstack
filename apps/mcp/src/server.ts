import * as Effect from "effect/Effect";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { Mcp } from "./mcp.service.ts";

export const Server = Effect.gen(function* () {
  const incoming = yield* HttpServerRequest.HttpServerRequest;
  const request = yield* HttpServerRequest.toWeb(incoming);
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (origin !== null && origin !== url.origin) {
    return HttpServerResponse.text("Forbidden", { status: 403 });
  }
  if (url.pathname !== "/mcp") {
    return HttpServerResponse.text("Not found", { status: 404 });
  }
  if (request.method !== "POST") {
    return HttpServerResponse.text("Method not allowed", {
      status: 405,
      headers: { Allow: "POST" },
    });
  }
  const mcp = yield* Mcp;
  return HttpServerResponse.fromWeb(yield* mcp.handle(request));
}).pipe(
  Effect.tapDefect((defect) => Effect.logError("MCP handler failed", defect)),
);
