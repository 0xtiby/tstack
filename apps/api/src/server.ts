import * as Http from "alchemy/Http";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder";
import * as HttpMiddleware from "effect/http/HttpMiddleware";
import * as HttpRouter from "effect/http/HttpRouter";
import * as HttpServerRequest from "effect/http/HttpServerRequest";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { Api } from "./api.ts";
import { AccountHandlers } from "./features/account/account.handler.ts";
import { authHandlers } from "./features/auth/auth.handler.ts";
import { Auth } from "./features/auth/auth.service.ts";
import { HealthHandlers } from "./features/health/health.handler.ts";
import { Health } from "./features/health/health.service.ts";
import { McpHandler } from "./mcp.handler.ts";
import { Mcp } from "./mcp.service.ts";

const CorsOrigin = Schema.String.check(
  Schema.makeFilter((origin) => {
    const url = URL.parse(origin);
    return (
      url !== null &&
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.origin === origin &&
      !url.hostname.includes("*")
    );
  }),
);

export const Server = Effect.gen(function* () {
  const allowedOrigins = yield* Config.schema(
    Schema.fromJsonString(Schema.Array(CorsOrigin)),
    "CORS_ALLOWED_ORIGINS",
  ).pipe(Config.withDefault<ReadonlyArray<string>>([]));
  const fetch = yield* HttpRouter.toHttpEffect(
    HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(
      Layer.provide(HealthHandlers),
      Layer.provide(AccountHandlers),
      Layer.provide(Http.Platform),
      Layer.merge(authHandlers(yield* Auth, allowedOrigins)),
    ),
  );
  const rest = HttpMiddleware.cors({
    // Effect treats an empty origin array as a wildcard; a predicate denies all.
    allowedOrigins: (origin) => allowedOrigins.includes(origin),
    allowedMethods: ["GET", "HEAD"],
    allowedHeaders: ["content-type"],
    credentials: false,
  })(fetch);
  const privateRest = HttpMiddleware.cors({
    allowedOrigins: (origin) => allowedOrigins.includes(origin),
    allowedMethods: ["GET", "POST"],
    allowedHeaders: ["content-type"],
    credentials: true,
  })(fetch).pipe(
    Effect.map(HttpServerResponse.setHeader("cache-control", "no-store")),
  );
  const mcp = McpHandler.pipe(
    Effect.provideService(Mcp, yield* Mcp),
    Effect.provideService(Auth, yield* Auth),
    Effect.provideService(Health, yield* Health),
  );
  return {
    fetch: Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      // REST preflight handling must not bypass MCP's Origin and method checks.
      const path = request.url.split("?", 1)[0]!;
      if (path === "/mcp") return yield* mcp;
      return yield* path === "/account" || path.startsWith("/api/auth/")
        ? privateRest
        : rest;
    }),
  };
});
