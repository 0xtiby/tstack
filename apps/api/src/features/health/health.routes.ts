import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint";
import * as HttpApiGroup from "effect/http-api/HttpApiGroup";
import { HealthResponse } from "./health.schema.ts";

export const HealthRoutes = HttpApiGroup.make("health").add(
  HttpApiEndpoint.get("getHealth", "/health", { success: HealthResponse }),
);
