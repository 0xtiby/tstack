import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { once } from "node:events";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  Client as ClientV2,
  StreamableHTTPClientTransport as TransportV2,
} from "@modelcontextprotocol/client";
import { unstable_dev } from "wrangler";

let worker;
let endpoint;
let api;
let apiStatus = 200;
let heldHealth;

before(async () => {
  api = createServer((request, response) => {
    assert.equal(request.url, "/health");
    assert.equal(request.headers.authorization, undefined);
    assert.equal(request.headers.cookie, undefined);
    if (heldHealth) {
      heldHealth.resolve(response);
      return;
    }
    response.writeHead(apiStatus, { "Content-Type": "application/json" });
    response.end(
      JSON.stringify(
        apiStatus === 200
          ? { status: "ok" }
          : { message: "private-upstream-detail" },
      ),
    );
  });
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  worker = await unstable_dev("src/index.ts", {
    config: "wrangler.jsonc",
    local: true,
    ip: "127.0.0.1",
    port: 0,
    inspectorPort: 0,
    persist: false,
    logLevel: "error",
    vars: { API_URL: `http://127.0.0.1:${api.address().port}` },
    experimental: { disableExperimentalWarning: true, watch: false },
  });
  endpoint = new URL(`http://127.0.0.1:${worker.port}/mcp`);
});

after(async () => {
  await worker?.stop();
  await new Promise((resolve) => api?.close(resolve));
});

function post(message, headers = {}) {
  return fetch(endpoint, {
    method: "POST",
    headers: {
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(message),
  });
}

async function readRpc(response) {
  if (response.headers.get("content-type")?.startsWith("text/event-stream")) {
    const data = (await response.text())
      .split("\n")
      .filter((line) => line.startsWith("data: "));
    assert.equal(data.length, 1);
    return JSON.parse(data[0].slice(6));
  }
  return response.json();
}

for (const [label, mode, era, version] of [
  ["modern pin", { pin: "2026-07-28" }, "modern", "2026-07-28"],
  ["modern auto", "auto", "modern", "2026-07-28"],
  ["legacy", "legacy", "legacy", "2025-11-25"],
]) {
  test(`the v2 client (${label}) negotiates and calls public health`, async () => {
    const client = new ClientV2(
      { name: "public-test", version: "1.0.0" },
      { versionNegotiation: { mode } },
    );
    const transport = new TransportV2(endpoint);
    try {
      await client.connect(transport);
      assert.equal(client.getProtocolEra(), era);
      assert.equal(client.getNegotiatedProtocolVersion(), version);
      assert.equal(transport.sessionId, undefined);
      assert.deepEqual(
        (await client.listTools()).tools.map((tool) => tool.name),
        ["health"],
      );
      const result = await client.callTool({ name: "health", arguments: {} });
      assert.notEqual(result.isError, true);
      assert.deepEqual(result.structuredContent, { status: "ok" });
    } finally {
      await client.close();
    }
  });
}

test("the v1 client discovers health and calls the API without sharing sessions", async () => {
  const client = new Client({ name: "local-test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(endpoint);
  try {
    await client.connect(transport);
    assert.deepEqual(client.getServerCapabilities(), {
      tools: { listChanged: true },
    });
    assert.deepEqual(client.getServerVersion(), {
      name: "@tstack/mcp",
      version: "0.0.0",
    });
    assert.equal(transport.sessionId, undefined);
    assert.deepEqual(await client.ping(), {});
    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map((tool) => tool.name),
      ["health"],
    );
    const result = await client.callTool({ name: "health", arguments: {} });
    assert.notEqual(result.isError, true);
    assert.deepEqual(result.structuredContent, { status: "ok" });
    for (const discover of [
      () => client.listResources(),
      () => client.listPrompts(),
    ]) {
      await assert.rejects(discover, { code: -32601 });
    }
  } finally {
    await client.close();
  }
});

test("mixed official clients negotiate and call health concurrently without forwarding credentials or changing API_URL", async () => {
  await Promise.all(
    Array.from({ length: 12 }, async (_, index) => {
      const legacy = index % 3 === 0;
      const client = legacy
        ? new Client({ name: `client-${index}`, version: "1.0.0" })
        : new ClientV2(
            { name: `client-${index}`, version: "1.0.0" },
            {
              versionNegotiation: {
                mode: index % 3 === 1 ? "legacy" : { pin: "2026-07-28" },
              },
            },
          );
      const Transport = legacy ? StreamableHTTPClientTransport : TransportV2;
      const transport = new Transport(endpoint, {
        requestInit: {
          headers: {
            Authorization: `Bearer private-client-${index}`,
            Cookie: `private-client=${index}`,
            "MCP-Session-Id": `untrusted-${index}`,
          },
        },
      });
      try {
        await client.connect(transport);
        assert.equal(transport.sessionId, undefined);
        assert.deepEqual(
          (await client.listTools()).tools.map((tool) => tool.name),
          ["health"],
        );
        const result = await client.callTool({
          name: "health",
          arguments: {
            API_URL: "https://attacker.invalid",
            url: "https://attacker.invalid",
          },
        });
        assert.deepEqual(result.structuredContent, { status: "ok" });
        assert.doesNotMatch(
          JSON.stringify(result),
          /private-client|untrusted|attacker/,
        );
      } finally {
        await client.close();
      }
    }),
  );
});

for (const mode of ["legacy", { pin: "2026-07-28" }]) {
  const era = mode === "legacy" ? "legacy" : "modern";
  test(
    `the ${era} v2 client cancels its local Worker call without disrupting another request`,
    { timeout: 10000 },
    async () => {
      const client = new ClientV2(
        { name: "cancel-test", version: "1.0.0" },
        { versionNegotiation: { mode } },
      );
      let upstream;
      try {
        await client.connect(new TransportV2(endpoint));
        heldHealth = Promise.withResolvers();
        const controller = new AbortController();
        const result = client.callTool(
          { name: "health", arguments: {} },
          { signal: controller.signal },
        );
        const rejected = assert.rejects(result);
        upstream = await heldHealth.promise;
        heldHealth = undefined;
        controller.abort();
        await rejected;
        const control = await client.callTool({
          name: "health",
          arguments: {},
        });
        assert.deepEqual(control.structuredContent, { status: "ok" });
      } finally {
        heldHealth = undefined;
        upstream?.end(JSON.stringify({ status: "ok" }));
        await client.close();
      }
    },
  );
}

test("health reports an API failure without leaking its payload", async () => {
  apiStatus = 503;
  const client = new Client({ name: "failure-test", version: "1.0.0" });
  try {
    await client.connect(new StreamableHTTPClientTransport(endpoint));
    const result = await client.callTool({ name: "health", arguments: {} });
    assert.equal(result.isError, true);
    assert.match(JSON.stringify(result.content), /health check failed/i);
    assert.doesNotMatch(
      JSON.stringify(result),
      /private-upstream-detail|127\.0\.0\.1|stack/,
    );
  } finally {
    apiStatus = 200;
    await client.close();
  }
});

test("only /mcp accepts POST; there are no standalone streams or sessions", async () => {
  const missing = await fetch(new URL("/other", endpoint), { method: "POST" });
  assert.equal(missing.status, 404);
  for (const method of ["GET", "DELETE", "PUT", "OPTIONS"]) {
    const response = await fetch(endpoint, {
      method,
      headers: { Accept: "text/event-stream" },
    });
    assert.equal(response.status, 405, method);
    assert.equal(response.headers.get("allow"), "POST");
    await response.text();
  }
});

test("Origin is checked before processing any HTTP method", async () => {
  for (const origin of [
    "https://attacker.example",
    "null",
    `${endpoint.origin}.evil.example`,
  ]) {
    for (const method of ["POST", "GET", "DELETE", "OPTIONS"]) {
      const response = await fetch(endpoint, {
        method,
        headers: { Origin: origin },
      });
      assert.equal(response.status, 403, `${method}: ${origin}`);
      assert.equal(response.headers.get("access-control-allow-origin"), null);
      assert.equal(await response.text(), "Forbidden");
    }
  }
  const response = await post(
    { jsonrpc: "2.0", id: 9, method: "ping" },
    { Origin: endpoint.origin },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await readRpc(response), {
    jsonrpc: "2.0",
    id: 9,
    result: {},
  });
});

test("the transport rejects malformed messages and invalid negotiation headers", async () => {
  const ping = { jsonrpc: "2.0", id: 17, method: "ping" };
  const cases = [
    [{ invalid: "sensitive-input" }, {}, 400, -32600],
    [ping, { Accept: "application/json" }, 406, -32000],
    [ping, { "Content-Type": "text/plain" }, 415, -32000],
    [
      ping,
      { "MCP-Protocol-Version": "unsupported" },
      400,
      -32602,
      { envelope: { missing: ["_meta"] } },
    ],
    [{ ...ping, method: "unknown/method" }, {}, 200, -32601],
  ];
  for (const [message, headers, status, code, data] of cases) {
    const response = await post(message, headers);
    assert.equal(response.status, status);
    const body = await readRpc(response);
    assert.equal(body.jsonrpc, "2.0");
    assert.equal(body.error.code, code);
    assert.equal(body.result, undefined);
    assert.deepEqual(body.error.data, data);
    assert.doesNotMatch(
      JSON.stringify(body),
      /sensitive-input|stack|node_modules|\.ts:\d/,
    );
  }
  const malformed = await fetch(endpoint, {
    method: "POST",
    headers: {
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    },
    body: '{"sensitive-input":',
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), {
    jsonrpc: "2.0",
    id: null,
    error: { code: -32700, message: "Parse error: Invalid JSON" },
  });
});

test("modern envelope and required HTTP headers must agree", async () => {
  const message = {
    jsonrpc: "2.0",
    id: 31,
    method: "tools/list",
    params: {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": {
          name: "header-test",
          version: "1.0.0",
        },
        "io.modelcontextprotocol/clientCapabilities": {},
      },
    },
  };
  const headers = {
    "MCP-Protocol-Version": "2026-07-28",
    "Mcp-Method": "tools/list",
  };
  const control = await post(message, headers);
  assert.equal(control.status, 200);
  assert.deepEqual(
    (await readRpc(control)).result.tools.map((tool) => tool.name),
    ["health"],
  );
  for (const invalid of [
    { "Mcp-Method": "tools/list" },
    { "MCP-Protocol-Version": "2026-07-28" },
    { ...headers, "MCP-Protocol-Version": "2025-11-25" },
    { ...headers, "Mcp-Method": "tools/call" },
  ]) {
    const response = await post(message, invalid);
    assert.equal(response.status, 400);
    const body = await readRpc(response);
    assert.equal(body.id, 31);
    assert.equal(body.error.code, -32020);
    assert.equal(body.result, undefined);
  }
});

test("notifications return 202 without a response body", async () => {
  const response = await post({
    jsonrpc: "2.0",
    method: "notifications/initialized",
  });
  assert.equal(response.status, 202);
  assert.equal(await response.text(), "");
});

test("concurrent clients reuse IDs without sharing negotiation or request data", async () => {
  const versions = ["2025-03-26", "2025-06-18", "2025-11-25", "2099-01-01"];
  await Promise.all(
    Array.from({ length: 12 }, async (_, index) => {
      const protocolVersion = versions[index % versions.length];
      const response = await post(
        {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion,
            clientInfo: { name: `client-${index}`, version: "1.0.0" },
            capabilities: index % 2 ? { roots: { listChanged: true } } : {},
          },
        },
        {
          Authorization: `Bearer private-client-${index}`,
          "MCP-Session-Id": `untrusted-${index}`,
        },
      );
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("mcp-session-id"), null);
      const body = await readRpc(response);
      assert.equal(body.id, 1);
      assert.equal(
        body.result.protocolVersion,
        protocolVersion === "2099-01-01" ? "2025-11-25" : protocolVersion,
      );
      assert.deepEqual(body.result.capabilities, {
        tools: { listChanged: true },
      });
      assert.doesNotMatch(
        JSON.stringify(body),
        /client-\d|private-client|untrusted/,
      );
      const ping = await post(
        { jsonrpc: "2.0", id: index + 100, method: "ping" },
        {
          "MCP-Protocol-Version": body.result.protocolVersion,
        },
      );
      assert.deepEqual(await readRpc(ping), {
        jsonrpc: "2.0",
        id: index + 100,
        result: {},
      });
    }),
  );
});

test("without API_URL both profiles remain discoverable and health fails safely", async () => {
  const unconfigured = await unstable_dev("src/index.ts", {
    config: "wrangler.jsonc",
    local: true,
    ip: "127.0.0.1",
    port: 0,
    inspectorPort: 0,
    persist: false,
    logLevel: "error",
    experimental: { disableExperimentalWarning: true, watch: false },
  });
  try {
    for (const mode of ["legacy", { pin: "2026-07-28" }]) {
      const client = new ClientV2(
        { name: "unconfigured-test", version: "1.0.0" },
        { versionNegotiation: { mode } },
      );
      try {
        await client.connect(
          new TransportV2(new URL(`http://127.0.0.1:${unconfigured.port}/mcp`)),
        );
        assert.deepEqual(
          (await client.listTools()).tools.map((tool) => tool.name),
          ["health"],
        );
        const result = await client.callTool({ name: "health", arguments: {} });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /health check failed/i);
        assert.doesNotMatch(
          JSON.stringify(result),
          /127\.0\.0\.1|Error:|node_modules|\.ts:\d/,
        );
      } finally {
        await client.close();
      }
    }
  } finally {
    await unconfigured.stop();
  }
});

test("unexpected Effect defects return an empty 500 without internal details", async () => {
  const faulty = await unstable_dev("test/fixtures/defect-worker.ts", {
    config: "wrangler.jsonc",
    local: true,
    ip: "127.0.0.1",
    port: 0,
    inspectorPort: 0,
    persist: false,
    logLevel: "error",
    experimental: { disableExperimentalWarning: true, watch: false },
  });
  try {
    const response = await fetch(`http://127.0.0.1:${faulty.port}/mcp`, {
      method: "POST",
    });
    assert.equal(response.status, 500);
    assert.equal(await response.text(), "");
    assert.doesNotMatch(
      JSON.stringify([...response.headers]),
      /private-mcp-defect-detail/,
    );
  } finally {
    await faulty.stop();
  }
});
