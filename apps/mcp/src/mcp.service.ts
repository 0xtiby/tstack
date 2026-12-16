import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/server/validators/cf-worker";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Scope from "effect/Scope";
import packageJson from "../package.json" with { type: "json" };
import { registerHealthTool } from "./features/health/health.tool.ts";

export class Mcp extends Context.Service<
  Mcp,
  {
    readonly handle: (
      request: Request,
    ) => Effect.Effect<Response, never, Scope.Scope>;
  }
>()("mcp/Mcp") {
  static readonly layer = Layer.succeed(
    Mcp,
    Mcp.of({
      handle: Effect.fn("Mcp.handle")(function* (request: Request) {
        const server = yield* Effect.acquireRelease(
          Effect.sync(
            () =>
              new McpServer(
                { name: packageJson.name, version: packageJson.version },
                { jsonSchemaValidator: new CfWorkerJsonSchemaValidator() },
              ),
          ),
          (server) => Effect.promise(() => server.close()),
        );
        registerHealthTool(server);
        const handler = yield* Effect.acquireRelease(
          Effect.sync(() =>
            createMcpHandler(() => server, { legacy: "stateless" }),
          ),
          (handler) => Effect.promise(() => handler.close()),
        );
        return yield* Effect.promise(() => handler.fetch(request));
      }),
    }),
  );
}
