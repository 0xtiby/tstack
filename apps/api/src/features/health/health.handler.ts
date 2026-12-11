import * as Effect from "effect/Effect";
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { Api } from "../../api.ts";
import { Health } from "./health.service.ts";

export const HealthHandlers = HttpApiBuilder.group(Api, "health", (handlers) =>
  Effect.gen(function* () {
    const health = yield* Health;
    return handlers.handle("getHealth", () =>
      health.check.pipe(
        Effect.map((data) =>
          HttpServerResponse.jsonUnsafe(data, {
            headers: { "Access-Control-Allow-Origin": "*" },
          }),
        ),
      ),
    );
  }),
);
