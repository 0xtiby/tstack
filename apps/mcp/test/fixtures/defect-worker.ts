import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpEffect from "effect/http/HttpEffect";
import { Mcp } from "../../src/mcp.service.ts";
import { Server } from "../../src/server.ts";

const server = HttpEffect.toWebHandlerLayer(
  Server.pipe(Effect.interruptible),
  Layer.succeed(Mcp, {
    handle: () => Effect.die(new Error("private-mcp-defect-detail")),
  }),
);

export default {
  fetch: (request: Request) => server.handler(request),
};
