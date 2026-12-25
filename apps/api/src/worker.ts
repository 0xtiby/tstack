import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import * as Effect from "effect/Effect";
import { Auth } from "./features/auth/auth.service.ts";
import { Health } from "./features/health/health.service.ts";
import { Mcp } from "./mcp.service.ts";
import { Server } from "./server.ts";
import { compatibility } from "./worker-config.ts";

export default class ApiWorker extends Cloudflare.Worker<ApiWorker>()(
  "Api",
  Effect.gen(function* () {
    const { name, stage } = yield* Stack;
    return {
      name: `${name}-${stage}`,
      main: import.meta.url,
      compatibility,
    };
  }),
  Server.pipe(Effect.provide([Health.layer, Auth.layer, Mcp.layer()])),
) {}
