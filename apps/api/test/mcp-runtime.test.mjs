import assert from "node:assert/strict";
import { test } from "node:test";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Logger from "effect/Logger";
import * as HttpEffect from "effect/http/HttpEffect";
import { Mcp } from "../src/mcp.service.ts";
import { McpHandler } from "../src/mcp.handler.ts";
import { Health } from "../src/features/health/health.service.ts";

test("defects are logged without exposing them in the HTTP response", async () => {
  const logs = [];
  const defect = new Error("private-mcp-defect-detail");
  const app = HttpEffect.toWebHandlerLayer(
    McpHandler,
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
      McpHandler,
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
      McpHandler,
      Layer.merge(
        Mcp.layer(),
        Layer.succeed(Health, {
          check: Effect.gen(function* () {
            yield* Effect.acquireRelease(
              Effect.sync(() => acquired.resolve()),
              () => Effect.sync(() => released.resolve()),
            );
            return yield* Effect.never;
          }).pipe(Effect.scoped),
        }),
      ),
    );
    try {
      const controller = new AbortController();
      const response = app.handler(
        new Request("http://mcp/mcp", {
          method: "POST",
          headers: {
            Accept: "application/json, text/event-stream",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name: "health", arguments: {} },
          }),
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
