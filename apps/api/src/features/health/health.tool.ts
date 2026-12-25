import type { McpServer } from "@modelcontextprotocol/server";
import * as Effect from "effect/Effect";
import { en } from "../../i18n/en.ts";
import type { Health } from "./health.service.ts";

export function registerHealthTool(
  server: McpServer,
  health: Health["Service"],
) {
  server.registerTool(
    "health",
    {
      description: en.health.description,
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (_, { mcpReq: { signal } }) => {
      try {
        const data = await Effect.runPromise(health.check, { signal });
        return {
          content: [{ type: "text", text: JSON.stringify(data) }],
          structuredContent: data,
        };
      } catch {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: en.health.requestFailed,
            },
          ],
        };
      }
    },
  );
}
