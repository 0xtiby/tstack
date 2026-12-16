import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import * as Effect from "effect/Effect";
import { Health } from "./features/health/health.service.ts";
import { Server } from "./server.ts";
import { compatibility } from "./worker-config.ts";

export default class ApiWorker extends Cloudflare.Worker<ApiWorker>()(
  "Api",
  Effect.gen(function* () {
    const { name, stage } = yield* Stack;
    const database = yield* Cloudflare.D1.Database("Identity", {
      migrations: "./drizzle",
    });
    const email = yield* Cloudflare.Email.SendEmail("EMAIL");
    return {
      name: `${name}-${stage}`,
      main: import.meta.url,
      compatibility,
      env: { IDENTITY_DB: database, EMAIL: email },
    };
  }),
  Server.pipe(Effect.provide(Health.layer)),
) {}
