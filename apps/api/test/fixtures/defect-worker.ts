import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { Auth } from "../../src/features/auth/auth.service.ts";
import { Health } from "../../src/features/health/health.service.ts";
import { Mcp } from "../../src/mcp.service.ts";
import { Server } from "../../src/server.ts";

export default Cloudflare.Worker(
  "Api",
  { main: import.meta.url },
  Server.pipe(
    Effect.provide([
      Auth.layer,
      Mcp.layer(),
      Layer.succeed(Health, {
        check: Effect.die(new Error("private-defect-detail")),
      }),
    ]),
  ),
);
