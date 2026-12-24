import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Miniflare } from "miniflare";
import { configureSdk, healthGetHealth } from "@tstack/sdk";
import { build } from "../scripts/build.ts";
import { openapi } from "../scripts/openapi.ts";
import { compatibility } from "../src/worker-config.ts";
import { testMcp } from "./mcp.ts";

test("the bundled Worker serves the health contract over REST and MCP", async (t) => {
  await build();
  const worker = new Miniflare({
    workers: [
      {
        config: {
          name: "api",
          compatibilityDate: compatibility.date,
          compatibilityFlags: compatibility.flags,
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
    assert.equal(response.headers.get("access-control-allow-origin"), null);
    assert.equal(
      response.headers.get("access-control-allow-credentials"),
      null,
    );
    assert.match(
      response.headers.get("content-type") ?? "",
      /^application\/json/,
    );
    assert.deepEqual(await response.json(), { status: "ok" });
    const crossOrigin = await worker.dispatchFetch("http://api/health", {
      headers: { Origin: "https://app.example.com" },
    });
    assert.equal(crossOrigin.status, 200);
    assert.equal(crossOrigin.headers.get("access-control-allow-origin"), null);
    configureSdk((await worker.ready).href);
    const sdkResponse = await healthGetHealth();
    assert.equal(sdkResponse.status, 200);
    assert.deepEqual(sdkResponse.data, { status: "ok" });
    await testMcp(t, new URL("/mcp", await worker.ready));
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
    assert.deepEqual(Object.keys(document.paths), ["/health", "/account"]);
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

async function checkPrivatePreflight(
  worker: Miniflare,
  origin: string,
  allowed: boolean,
) {
  for (const [path, method] of [
    ["/account", "GET"],
    ["/api/auth/sign-out", "POST"],
  ] as const) {
    const response = await worker.dispatchFetch(`http://api${path}`, {
      method: "OPTIONS",
      headers: { Origin: origin, "Access-Control-Request-Method": method },
    });
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      allowed ? origin : null,
    );
    if (allowed) {
      assert.equal(
        response.headers.get("access-control-allow-credentials"),
        "true",
      );
      assert.ok(
        response.headers.get("access-control-allow-methods")?.includes(method),
      );
    }
  }
}

test("CORS permits only configured exact origins, including preflights", async () => {
  await build();
  const worker = new Miniflare({
    workers: [
      {
        config: {
          name: "cors",
          compatibilityDate: compatibility.date,
          compatibilityFlags: compatibility.flags,
          env: {
            CORS_ALLOWED_ORIGINS: {
              type: "text",
              value: '["https://app.example.com","http://localhost:4100"]',
            },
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
  });
  try {
    for (const method of ["POST", "OPTIONS"]) {
      const response = await worker.dispatchFetch("http://api/mcp?x=1", {
        method,
        headers: { Origin: "https://app.example.com" },
      });
      assert.equal(response.status, 403);
      assert.equal(response.headers.get("access-control-allow-origin"), null);
    }
    for (const [origin, allowed] of [
      ["https://app.example.com", true],
      ["http://localhost:4100", true],
      ["https://app.example.com.attacker.test", false],
      ["https://sub.app.example.com", false],
      ["http://app.example.com", false],
      ["https://app.example.com:8443", false],
      ["null", false],
    ] as const) {
      await checkPrivatePreflight(worker, origin, allowed);
      for (const method of ["GET", "OPTIONS"]) {
        const response = await worker.dispatchFetch("http://api/health", {
          method,
          headers: {
            Origin: origin,
            ...(method === "OPTIONS"
              ? {
                  "Access-Control-Request-Method": "GET",
                  "Access-Control-Request-Headers": "content-type",
                }
              : {}),
          },
        });
        assert.equal(response.status, method === "GET" ? 200 : 204);
        assert.equal(
          response.headers.get("access-control-allow-origin"),
          allowed ? origin : null,
          `${method} from ${origin}`,
        );
        assert.match(response.headers.get("vary") ?? "", /\bOrigin\b/i);
        assert.equal(
          response.headers.get("access-control-allow-credentials"),
          null,
        );
        if (method === "OPTIONS" && allowed) {
          assert.equal(
            response.headers.get("access-control-allow-methods"),
            "GET, HEAD",
          );
          assert.equal(
            response.headers.get("access-control-allow-headers"),
            "content-type",
          );
        }
      }
    }
    const nativeResponse = await worker.dispatchFetch("http://api/health");
    assert.equal(nativeResponse.status, 200);
    assert.equal(
      nativeResponse.headers.get("access-control-allow-origin"),
      null,
    );
    assert.deepEqual(await nativeResponse.json(), { status: "ok" });
  } finally {
    await worker.dispose();
  }
});

test("empty or invalid CORS configuration never enables wildcard access", async () => {
  await build();
  const contents = await readFile("dist/worker.js", "utf8");
  for (const value of [
    "[]",
    '["*"]',
    '["https://*.example.com"]',
    '["https://app.example.com/path"]',
    '["https://app.example.com","null"]',
    "not-json",
  ]) {
    const worker = new Miniflare({
      workers: [
        {
          config: {
            name: "cors-config",
            compatibilityDate: compatibility.date,
            compatibilityFlags: compatibility.flags,
            env: { CORS_ALLOWED_ORIGINS: { type: "text", value } },
            manifest: {
              mainModule: "worker.js",
              modules: { "worker.js": { type: "esm", contents } },
            },
          },
        },
      ],
    });
    try {
      const response = await worker.dispatchFetch("http://api/health", {
        headers: { Origin: "https://app.example.com" },
      });
      assert.equal(response.status, value === "[]" ? 200 : 500, value);
      assert.equal(response.headers.get("access-control-allow-origin"), null);
    } finally {
      await worker.dispose();
    }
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
          compatibilityFlags: compatibility.flags,
          env: {
            CORS_ALLOWED_ORIGINS: {
              type: "text",
              value: '["https://app.example.com"]',
            },
          },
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
    const response = await worker.dispatchFetch("http://api/health", {
      headers: { Origin: "https://app.example.com" },
    });
    assert.equal(response.status, 500);
    assert.equal(
      response.headers.get("access-control-allow-origin"),
      "https://app.example.com",
    );
    assert.equal(await response.text(), "");
    assert.doesNotMatch(
      JSON.stringify([...response.headers]),
      /private-defect-detail/,
    );
    configureSdk((await worker.ready).href);
    await assert.rejects(healthGetHealth(), { status: 500, info: {} });
    const client = new Client({ name: "failure-test", version: "1.0.0" });
    try {
      await client.connect(
        new StreamableHTTPClientTransport(new URL("/mcp", await worker.ready)),
      );
      const result = await client.callTool({ name: "health", arguments: {} });
      assert.equal(result.isError, true);
      assert.match(JSON.stringify(result.content), /health check failed/i);
      assert.doesNotMatch(
        JSON.stringify(result),
        /private-defect-detail|stack/,
      );
    } finally {
      await client.close();
    }
  } finally {
    await worker.dispose();
    await rm(outdir, { recursive: true, force: true });
  }
});
