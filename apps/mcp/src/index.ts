import * as Effect from "effect/Effect";
import * as HttpEffect from "effect/http/HttpEffect";
import { Mcp } from "./mcp.service.ts";
import { Server } from "./server.ts";

const server = HttpEffect.toWebHandlerLayer(
  Server.pipe(Effect.interruptible),
  Mcp.layer,
);

export default {
  fetch: (request: Request) => server.handler(request),
} satisfies ExportedHandler;
