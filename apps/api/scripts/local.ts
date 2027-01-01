import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Miniflare, type MiniflareOptions } from "miniflare";
import { compatibility } from "../src/worker-config.ts";
import { build } from "./build.ts";
import { migrateLocal } from "./migrate-local.ts";

await build();
const options: MiniflareOptions = {
  host: "127.0.0.1",
  resourcePersistencePath: ".alchemy/miniflare",
  resourceTmpPath: ".alchemy/mail",
  workers: [
    {
      config: {
        name: "api",
        compatibilityDate: compatibility.date,
        compatibilityFlags: compatibility.flags,
        env: {
          DB: { type: "d1", id: "local" },
          EMAIL: { type: "send-email" },
          IOS_BUNDLE_IDENTIFIER: {
            type: "text",
            value: process.env.IOS_BUNDLE_IDENTIFIER ?? "",
          },
          GOOGLE_CLIENT_ID: {
            type: "text",
            value: process.env.GOOGLE_CLIENT_ID ?? "",
          },
          GOOGLE_CLIENT_SECRET: {
            type: "text",
            value: process.env.GOOGLE_CLIENT_SECRET ?? "",
          },
          GOOGLE_NATIVE_CLIENT_IDS: {
            type: "text",
            value: process.env.GOOGLE_NATIVE_CLIENT_IDS ?? "",
          },
          APPLE_SERVICES_ID: {
            type: "text",
            value: process.env.APPLE_SERVICES_ID ?? "",
          },
          APPLE_TEAM_ID: {
            type: "text",
            value: process.env.APPLE_TEAM_ID ?? "",
          },
          APPLE_KEY_ID: { type: "text", value: process.env.APPLE_KEY_ID ?? "" },
          APPLE_PRIVATE_KEY: {
            type: "text",
            value: process.env.APPLE_PRIVATE_KEY ?? "",
          },
          CORS_ALLOWED_ORIGINS: {
            type: "text",
            value: process.env.CORS_ALLOWED_ORIGINS ?? "[]",
          },
          BETTER_AUTH_SECRET: {
            type: "text",
            value:
              process.env.BETTER_AUTH_SECRET ?? randomBytes(32).toString("hex"),
          },
          BETTER_AUTH_URL: {
            type: "text",
            value:
              process.env.BETTER_AUTH_URL ??
              `http://localhost:${process.env.PORT}`,
          },
          EMAIL_FROM: { type: "text", value: "login@example.com" },
        },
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
};
// Only bind the service port once the database is ready for sign-in.
const worker = new Miniflare({ ...options, port: 0 });
await migrateLocal(worker);
await worker.setOptions({ ...options, port: Number(process.env.PORT) });
