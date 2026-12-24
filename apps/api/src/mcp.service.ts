import {
  createMcpHandler,
  McpServer,
  type CallToolResult,
} from "@modelcontextprotocol/server";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/server/validators/cf-worker";
import type { RuntimeContext } from "alchemy/RuntimeContext";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as Scope from "effect/Scope";
import packageJson from "../package.json" with { type: "json" };
import {
  Auth,
  type McpScope,
  type Principal,
} from "./features/auth/auth.service.ts";
import { Health } from "./features/health/health.service.ts";
import { registerHealthTool } from "./features/health/health.tool.ts";
import { en } from "./i18n/en.ts";

type ProtectedTool = {
  name: string;
  scope: McpScope;
  execute: (principal: Principal) => Effect.Effect<CallToolResult>;
};

function requestServer(
  health: Health["Service"],
  tools: readonly ProtectedTool[],
  target: ProtectedTool | undefined,
  principal: Principal | null,
) {
  const server = new McpServer(
    { name: "@tstack/mcp", version: packageJson.version },
    { jsonSchemaValidator: new CfWorkerJsonSchemaValidator() },
  );
  registerHealthTool(server, health);
  for (const tool of tools) {
    server.registerTool(
      tool.name,
      { inputSchema: {} },
      async (_, { mcpReq }) => {
        if (!principal || tool !== target)
          return {
            isError: true,
            content: [{ type: "text", text: en.http.forbidden }],
          };
        return Effect.runPromise(tool.execute(principal), {
          signal: mcpReq.signal,
        });
      },
    );
  }
  return server;
}

export class Mcp extends Context.Service<
  Mcp,
  {
    readonly handle: (
      request: Request,
    ) => Effect.Effect<
      Response,
      never,
      Scope.Scope | Health | Auth | RuntimeContext
    >;
  }
>()("mcp/Mcp") {
  static layer(tools: readonly ProtectedTool[] = []) {
    return Layer.succeed(
      Mcp,
      Mcp.of({
        handle: Effect.fn("Mcp.handle")(function* (request: Request) {
          const health = yield* Health;
          // Challenges must precede the SDK opening a legacy event stream.
          const body = tools.length
            ? yield* Effect.tryPromise(
                () =>
                  request.clone().json() as Promise<{
                    method?: string;
                    params?: { name?: string };
                  }>,
              ).pipe(Effect.orElseSucceed(() => null))
            : null;
          const target =
            body?.method === "tools/call"
              ? tools.find((tool) => tool.name === body.params?.name)
              : undefined;
          const principal = target
            ? yield* (yield* Auth).mcpPrincipal(request, target.scope)
            : null;
          if (principal instanceof Response) return principal;
          const handler = yield* Effect.acquireRelease(
            Effect.sync(() =>
              createMcpHandler(
                () => requestServer(health, tools, target, principal),
                { legacy: "stateless" },
              ),
            ),
            (handler) => Effect.promise(() => handler.close()),
          );
          return yield* Effect.promise(() => handler.fetch(request));
        }),
      }),
    );
  }
}
