import * as Effect from "effect/Effect";
import * as HttpEffect from "effect/http/HttpEffect";
import { env } from "cloudflare:workers";
import { configureSdk } from "@tstack/sdk";
import { Mcp } from "./mcp.service.ts";
import { Server } from "./server.ts";

if (typeof env.API_URL === "string" && env.API_URL) configureSdk(env.API_URL);

const server = HttpEffect.toWebHandlerLayer(
  Server.pipe(Effect.interruptible),
  Mcp.layer,
);

export default {
  fetch: (request: Request) => server.handler(request),
} satisfies ExportedHandler;
