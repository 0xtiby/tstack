import { WorkerBundle } from "@alchemy.run/cloudflare/Workers/Sources/Rolldown";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import packageJson from "../../../package.json" with { type: "json" };
import { compatibility } from "../src/worker-config.ts";

export const build = (main = "src/worker.ts", outdir = "dist") =>
  Effect.runPromise(
    Effect.gen(function* () {
      const bundler = yield* WorkerBundle;
      return yield* bundler.build({
        id: "Api",
        main,
        compatibility,
        entry: { kind: "effect", exports: {} },
        stack: { name: `${packageJson.name}-api`, stage: "local" },
        extraOptions: {
          output: {
            dir: outdir,
            entryFileNames: "worker.js",
            codeSplitting: false,
          },
        },
      });
    }).pipe(Effect.provide(NodeServices.layer)),
  );

if (import.meta.main) await build();
