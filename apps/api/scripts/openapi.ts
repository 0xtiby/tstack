import { mkdir, writeFile } from "node:fs/promises";
import * as OpenApi from "effect/http-api/OpenApi";
import { Api } from "../src/api.ts";

export const openapi = JSON.stringify(OpenApi.fromApi(Api), null, 2) + "\n";

if (import.meta.main) {
  await mkdir("generated", { recursive: true });
  await writeFile("generated/openapi.json", openapi);
}
