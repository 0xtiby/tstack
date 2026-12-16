import type { McpServer } from "@modelcontextprotocol/server";
import { healthGetHealth } from "@tstack/sdk";
import { en } from "../../i18n/en.ts";

export function registerHealthTool(server: McpServer) {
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
        const { data } = await healthGetHealth({ signal });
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
