import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { configureSdk } from "@tstack/sdk";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Logger from "effect/Logger";
import * as HttpEffect from "effect/http/HttpEffect";
import { Mcp } from "./src/mcp.service.ts";
import { Server } from "./src/server.ts";

for (const mode of ["legacy", { pin: "2026-07-28" }]) {
  const era = mode === "legacy" ? "legacy" : "modern";
  test(
    `an aborted ${era} HTTP request cancels the real upstream health request`,
    { timeout: 10000 },
    async () => {
      const started = Promise.withResolvers();
      const api = createServer((request, response) => {
        assert.equal(request.url, "/health");
        started.resolve(response);
      });
      api.listen(0, "127.0.0.1");
      await once(api, "listening");
      configureSdk(`http://127.0.0.1:${api.address().port}`);
      const app = HttpEffect.toWebHandlerLayer(
        Server.pipe(Effect.interruptible),
        Mcp.layer,
      );
      const client = new Client(
        { name: "abort-test", version: "1.0.0" },
        { versionNegotiation: { mode } },
      );
      let upstream;
      const controller = new AbortController();
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL("http://mcp/mcp"), {
            fetch: (url, init) =>
              app.handler(
                new Request(url, {
                  ...init,
                  signal: AbortSignal.any([
                    controller.signal,
                    ...(init?.signal ? [init.signal] : []),
                  ]),
                }),
              ),
          }),
        );
        const result = client.callTool(
          { name: "health", arguments: {} },
          { signal: controller.signal },
        );
        const rejected = assert.rejects(result);
        upstream = await started.promise;
        const closed = once(upstream, "close", {
          signal: AbortSignal.timeout(2000),
        });
        controller.abort();
        await rejected;
        await closed;
      } finally {
        upstream?.destroy();
        await client.close();
        await app.dispose();
        await new Promise((resolve) => api.close(resolve));
      }
    },
  );
}

test("defects are logged without exposing them in the HTTP response", async () => {
  const logs = [];
  const defect = new Error("private-mcp-defect-detail");
  const app = HttpEffect.toWebHandlerLayer(
    Server.pipe(Effect.interruptible),
    Layer.mergeAll(
      Layer.succeed(Mcp, { handle: () => Effect.die(defect) }),
      Logger.layer([Logger.make((entry) => logs.push(entry))]),
    ),
  );
  try {
    const response = await app.handler(
      new Request("http://mcp/mcp", { method: "POST" }),
    );
    assert.equal(response.status, 500);
    assert.equal(await response.text(), "");
    assert.ok(
      logs.some(
        (entry) => entry.logLevel === "Error" && entry.message.includes(defect),
      ),
    );
  } finally {
    await app.dispose();
  }
});

test(
  "request resources stay alive until the response body is consumed",
  { timeout: 5000 },
  async () => {
    const released = Promise.withResolvers();
    let open = false;
    const app = HttpEffect.toWebHandlerLayer(
      Server.pipe(Effect.interruptible),
      Layer.succeed(Mcp, {
        handle: Effect.fnUntraced(function* () {
          yield* Effect.acquireRelease(
            Effect.sync(() => {
              open = true;
            }),
            () =>
              Effect.sync(() => {
                open = false;
                released.resolve();
              }),
          );
          return new Response("response body");
        }),
      }),
    );
    try {
      const response = await app.handler(
        new Request("http://mcp/mcp", { method: "POST" }),
      );
      assert.equal(open, true);
      assert.equal(await response.text(), "response body");
      await released.promise;
      assert.equal(open, false);
    } finally {
      await app.dispose();
    }
  },
);

test(
  "an aborted request interrupts its Effect and releases its resources",
  { timeout: 5000 },
  async () => {
    const acquired = Promise.withResolvers();
    const released = Promise.withResolvers();
    const app = HttpEffect.toWebHandlerLayer(
      Server.pipe(Effect.interruptible),
      Layer.succeed(Mcp, {
        handle: Effect.fnUntraced(function* () {
          yield* Effect.acquireRelease(
            Effect.sync(() => acquired.resolve()),
            () => Effect.sync(() => released.resolve()),
          );
          return yield* Effect.never;
        }),
      }),
    );
    try {
      const controller = new AbortController();
      const response = app.handler(
        new Request("http://mcp/mcp", {
          method: "POST",
          signal: controller.signal,
        }),
      );
      await acquired.promise;
      controller.abort();
      assert.equal((await response).status, 499);
      await released.promise;
    } finally {
      await app.dispose();
    }
  },
);
