import * as HttpApi from "effect/http-api/HttpApi";
import * as OpenApi from "effect/http-api/OpenApi";
import { AccountRoutes } from "./features/account/account.routes.ts";
import { HealthRoutes } from "./features/health/health.routes.ts";

export const Api = HttpApi.make("Api")
  .add(HealthRoutes)
  .add(AccountRoutes)
  .annotate(OpenApi.Title, "API")
  .annotate(OpenApi.Version, "0.0.0");
