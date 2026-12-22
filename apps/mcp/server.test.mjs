import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { once } from "node:events";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { unstable_dev } from "wrangler";

let worker;
let endpoint;
let api;
let apiStatus = 200;

before(async () => {
  api = createServer((request, response) => {
    assert.equal(request.url, "/health");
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

test("the SDK client discovers health and calls the API without sharing sessions", async () => {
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
  assert.deepEqual(await response.json(), {
    jsonrpc: "2.0",
    id: 9,
    result: {},
  });
});

test("the transport rejects malformed messages and invalid negotiation headers", async () => {
  const ping = { jsonrpc: "2.0", id: 17, method: "ping" };
  const cases = [
    [{ invalid: "sensitive-input" }, {}, 400, -32700],
    [ping, { Accept: "application/json" }, 406, -32000],
    [ping, { "Content-Type": "text/plain" }, 415, -32000],
    [ping, { "MCP-Protocol-Version": "unsupported" }, 400, -32000],
    [{ ...ping, method: "unknown/method" }, {}, 200, -32601],
  ];
  for (const [message, headers, status, code] of cases) {
    const response = await post(message, headers);
    assert.equal(response.status, status);
    const body = await response.json();
    assert.equal(body.jsonrpc, "2.0");
    assert.equal(body.error.code, code);
    assert.equal(body.result, undefined);
    assert.equal(body.error.data, undefined);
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
      const body = await response.json();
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
      assert.deepEqual(await ping.json(), {
        jsonrpc: "2.0",
        id: index + 100,
        result: {},
      });
    }),
  );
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
