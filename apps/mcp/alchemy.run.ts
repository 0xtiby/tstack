import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stack } from "alchemy";
import * as Effect from "effect/Effect";
import packageJson from "../../package.json" with { type: "json" };

const stackName = `${packageJson.name}-mcp`;

export default Stack(
  stackName,
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const { stage } = yield* Stack;
    const worker = yield* Cloudflare.Worker("Server", {
      name: `${stackName}-${stage}`,
      main: `${import.meta.dirname}/src/index.ts`,
      compatibility: { date: "2026-12-09" },
      observability: {
        enabled: true,
        logs: { enabled: true, invocationLogs: false },
        traces: { enabled: true },
      },
    });
    return { url: worker.url };
  }),
);
