import { defineConfig } from "orval";

const output = {
  schemas: { path: "./src/generated/models.ts", mode: "single" as const },
  baseUrl: {
    runtime: "getApiBaseUrl()",
    imports: [{ name: "getApiBaseUrl", importPath: "../config.js" }],
  },
  override: { fetch: { forceSuccessResponse: true } },
};

export default defineConfig({
  client: {
    input: "../../apps/api/generated/openapi.json",
    output: { ...output, target: "./src/generated/client.ts", client: "fetch" },
  },
  reactQuery: {
    input: "../../apps/api/generated/openapi.json",
    output: {
      ...output,
      target: "./src/generated/react-query.ts",
      client: "react-query",
      override: { ...output.override, query: { useSuspenseQuery: true } },
    },
  },
});
