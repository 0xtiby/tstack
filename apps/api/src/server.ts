import * as Http from "alchemy/Http";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder";
import * as HttpRouter from "effect/http/HttpRouter";
import { Api } from "./api.ts";
import { HealthHandlers } from "./features/health/health.handler.ts";

export const Server = HttpRouter.toHttpEffect(
  HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(
    Layer.provide(HealthHandlers),
    Layer.provide(Http.Platform),
  ),
).pipe(Effect.map((fetch) => ({ fetch })));
