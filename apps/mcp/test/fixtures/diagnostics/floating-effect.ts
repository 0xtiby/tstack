import * as Effect from "effect/Effect";

export const program = Effect.gen(function* () {
  Effect.succeed(42);
  yield* Effect.void;
});
