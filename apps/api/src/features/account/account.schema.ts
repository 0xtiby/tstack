import * as Schema from "effect/Schema";

export const Account = Schema.Struct({
  id: Schema.String,
  email: Schema.String,
});
