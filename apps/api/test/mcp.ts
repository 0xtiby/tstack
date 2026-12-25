import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

export async function messageBody(response: {
  headers: Pick<Headers, "get">;
  text(): Promise<string>;
  json(): Promise<unknown>;
}) {
  if (!response.headers.get("content-type")?.startsWith("text/event-stream"))
    return response.json();
  const events = (await response.text())
    .split("\n")
    .filter((line) => line.startsWith("data:"));
  assert.equal(events.length, 1);
  return JSON.parse(events[0]!.slice(5));
}

export async function testMcp(t: TestContext, endpoint: URL) {
  function post(message: unknown, headers: Record<string, string> = {}) {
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

  await t.test(
    "two SDK clients discover and call health without sharing sessions",
    async () => {
      await Promise.all(
        ["2025-11-25", "2026-07-28"].map(async (version) => {
          const client = new Client(
            { name: "diagnostic", version: "1.0.0" },
            {
              supportedProtocolVersions: [version],
              versionNegotiation: {
                mode: version === "2025-11-25" ? "legacy" : { pin: version },
              },
            },
          );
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
            if (version === "2025-11-25")
              assert.deepEqual(await client.ping(), {});
            const { tools } = await client.listTools();
            assert.deepEqual(
              tools.map((tool) => tool.name),
              ["health"],
            );
            const result = await client.callTool({
              name: "health",
              arguments: {},
            });
            assert.notEqual(result.isError, true);
            assert.deepEqual(result.structuredContent, { status: "ok" });
            assert.deepEqual((await client.listResources()).resources, []);
            assert.deepEqual((await client.listPrompts()).prompts, []);
          } finally {
            await client.close();
          }
        }),
      );
    },
  );

  await t.test(
    "only /mcp accepts POST; there are no standalone streams or sessions",
    async () => {
      const missing = await fetch(new URL("/other", endpoint), {
        method: "POST",
      });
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
    },
  );

  await t.test(
    "Origin is checked before processing any HTTP method",
    async () => {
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
          assert.equal(
            response.headers.get("access-control-allow-origin"),
            null,
          );
          assert.equal(await response.text(), "Forbidden");
        }
      }
      const response = await post(
        { jsonrpc: "2.0", id: 9, method: "ping" },
        { Origin: endpoint.origin },
      );
      assert.equal(response.status, 200);
      assert.deepEqual(await messageBody(response), {
        jsonrpc: "2.0",
        id: 9,
        result: {},
      });
    },
  );

  await t.test(
    "the transport rejects malformed messages and invalid negotiation headers",
    async () => {
      const ping = { jsonrpc: "2.0", id: 17, method: "ping" };
      const cases: [unknown, Record<string, string>, number, number][] = [
        [{ invalid: "sensitive-input" }, {}, 400, -32600],
        [ping, { Accept: "application/json" }, 406, -32000],
        [ping, { "Content-Type": "text/plain" }, 415, -32000],
        [ping, { "MCP-Protocol-Version": "unsupported" }, 400, -32602],
        [{ ...ping, method: "unknown/method" }, {}, 200, -32601],
      ];
      for (const [message, headers, status, code] of cases) {
        const response = await post(message, headers);
        assert.equal(response.status, status);
        const body = await messageBody(response);
        assert.equal(body.jsonrpc, "2.0");
        assert.equal(body.error.code, code);
        assert.equal(body.result, undefined);
        assert.deepEqual(
          body.error.data,
          code === -32602 ? { envelope: { missing: ["_meta"] } } : undefined,
        );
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
    },
  );

  await t.test("notifications return 202 without a response body", async () => {
    const response = await post({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    });
    assert.equal(response.status, 202);
    assert.equal(await response.text(), "");
  });

  await t.test(
    "concurrent clients reuse IDs without sharing negotiation or request data",
    async () => {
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
          const body = await messageBody(response);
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
          assert.deepEqual(await messageBody(ping), {
            jsonrpc: "2.0",
            id: index + 100,
            result: {},
          });
        }),
      );
    },
  );
}
