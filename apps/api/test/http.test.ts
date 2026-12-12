import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { test } from "node:test";
import { Miniflare } from "miniflare";
import { configureSdk, healthGetHealth } from "@tstack/sdk";
import { build } from "../scripts/build.ts";
import { openapi } from "../scripts/openapi.ts";
import { compatibility } from "../src/worker-config.ts";

test("the bundled Worker serves the health contract", async () => {
  await build();
  const worker = new Miniflare({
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
  try {
    const response = await worker.dispatchFetch("http://api/health");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    assert.equal(
      response.headers.get("access-control-allow-credentials"),
      null,
    );
    assert.match(
      response.headers.get("content-type") ?? "",
      /^application\/json/,
    );
    assert.deepEqual(await response.json(), { status: "ok" });
    configureSdk((await worker.ready).href);
    const sdkResponse = await healthGetHealth();
    assert.equal(sdkResponse.status, 200);
    assert.deepEqual(sdkResponse.data, { status: "ok" });
    const missing = await worker.dispatchFetch("http://api/missing");
    assert.equal(missing.status, 404);
    const spec = await readFile("generated/openapi.json", "utf8");
    assert.equal(
      spec,
      openapi,
      "regenerate OpenAPI after changing the contract",
    );
    assert.deepEqual(
      await (await worker.dispatchFetch("http://api/openapi.json")).json(),
      JSON.parse(spec),
    );
    const document = JSON.parse(spec);
    assert.deepEqual(Object.keys(document.paths), ["/health"]);
    assert.deepEqual(
      document.paths["/health"].get.responses["200"].content["application/json"]
        .schema,
      {
        type: "object",
        properties: { status: { type: "string", enum: ["ok"] } },
        required: ["status"],
        additionalProperties: false,
      },
    );
  } finally {
    await worker.dispose();
  }
});

test("unexpected defects return a generic 500 without leaking details", async () => {
  const outdir = await mkdtemp("dist/defect-");
  await build("test/fixtures/defect-worker.ts", outdir);
  const worker = new Miniflare({
    workers: [
      {
        config: {
          name: "defect",
          compatibilityDate: compatibility.date,
          manifest: {
            mainModule: "worker.js",
            modules: {
              "worker.js": {
                type: "esm",
                contents: await readFile(`${outdir}/worker.js`, "utf8"),
              },
            },
          },
        },
      },
    ],
  });
  try {
    const response = await worker.dispatchFetch("http://api/health");
    assert.equal(response.status, 500);
    assert.equal(await response.text(), "");
    assert.doesNotMatch(
      JSON.stringify([...response.headers]),
      /private-defect-detail/,
    );
    configureSdk((await worker.ready).href);
    await assert.rejects(healthGetHealth(), { status: 500, info: {} });
  } finally {
    await worker.dispose();
    await rm(outdir, { recursive: true, force: true });
  }
});
