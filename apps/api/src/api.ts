import * as Schema from "effect/Schema";
import * as HttpApi from "effect/http-api/HttpApi";
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint";
import * as HttpApiGroup from "effect/http-api/HttpApiGroup";
import * as OpenApi from "effect/http-api/OpenApi";

export const HealthResponse = Schema.Struct({ status: Schema.Literal("ok") });

export const Api = HttpApi.make("Api")
  .add(
    HttpApiGroup.make("health").add(
      HttpApiEndpoint.get("getHealth", "/health", { success: HealthResponse }),
    ),
  )
  .annotate(OpenApi.Title, "API")
  .annotate(OpenApi.Version, "0.0.0");
