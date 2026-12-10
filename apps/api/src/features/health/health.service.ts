import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type { HealthResponse } from "./health.schema.ts";

export class Health extends Context.Service<
  Health,
  { readonly check: Effect.Effect<typeof HealthResponse.Type> }
>()("api/Health") {
  static readonly layer = Layer.succeed(Health, {
    check: Effect.succeed({ status: "ok" } as const),
  });
}
