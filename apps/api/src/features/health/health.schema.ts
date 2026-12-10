import * as Schema from "effect/Schema";

export const HealthResponse = Schema.Struct({ status: Schema.Literal("ok") });
