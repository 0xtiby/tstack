import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { healthGetHealth } from "@tstack/sdk";

export function registerHealthTool(server: McpServer) {
  server.registerTool(
    "health",
    {
      description:
        "Check whether the TStack API responds with its health status. No authentication or input is required.",
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (_, { signal }) => {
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
              text: "The API health check failed. Check API_URL and API availability.",
            },
          ],
        };
      }
    },
  );
}
