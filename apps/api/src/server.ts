import * as Http from "alchemy/Http";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder";
import * as HttpMiddleware from "effect/http/HttpMiddleware";
import * as HttpRouter from "effect/http/HttpRouter";
import { Api } from "./api.ts";
import { AuthRoutes } from "./features/auth/auth.routes.ts";
import { HealthHandlers } from "./features/health/health.handler.ts";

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
    Layer.mergeAll(
      HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }),
      AuthRoutes(allowedOrigins),
    ).pipe(Layer.provide(HealthHandlers), Layer.provide(Http.Platform)),
  );
  return {
    fetch: HttpMiddleware.cors({
      // Effect treats an empty origin array as a wildcard; a predicate denies all.
      allowedOrigins: (origin) => allowedOrigins.includes(origin),
      allowedMethods: ["GET", "HEAD", "POST"],
      allowedHeaders: ["content-type"],
      credentials: true,
    })(fetch),
  };
});
