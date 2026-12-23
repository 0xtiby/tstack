import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { compatibility } from "../src/worker-config.ts";
import { build } from "./build.ts";

await build();
const worker = new Miniflare({
  host: "127.0.0.1",
  port: Number(process.env.PORT),
  workers: [
    {
      config: {
        name: "api",
        compatibilityDate: compatibility.date,
        manifest: {
          mainModule: "worker.js",
          modules: {
            "worker.js": {
              type: "esm",
              contents: await readFile("dist/worker.js", "utf8"),
            },
          },
        },
      },
    },
  ],
});
await worker.ready;
