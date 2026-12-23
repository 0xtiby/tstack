import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/cfworker-provider.js";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Scope from "effect/Scope";
import packageJson from "../package.json" with { type: "json" };
import { Health } from "./features/health/health.service.ts";
import { registerHealthTool } from "./features/health/health.tool.ts";

export class Mcp extends Context.Service<
  Mcp,
  {
    readonly handle: (
      request: Request,
    ) => Effect.Effect<Response, never, Scope.Scope | Health>;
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
                { name: "@tstack/mcp", version: packageJson.version },
                { jsonSchemaValidator: new CfWorkerJsonSchemaValidator() },
              ),
          ),
          (server) => Effect.promise(() => server.close()),
        );
        registerHealthTool(server, yield* Health);
        const transport = new WebStandardStreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });
        yield* Effect.promise(() => server.connect(transport));
        return yield* Effect.promise(() => transport.handleRequest(request));
      }),
    }),
  );
}
