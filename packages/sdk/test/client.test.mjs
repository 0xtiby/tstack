import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { configureSdk, healthGetHealth } from "@tstack/sdk";
import { getHealthGetHealthQueryOptions } from "@tstack/sdk/react-query";

test("the SDK requires an explicit HTTP(S) API URL", async () => {
  await assert.rejects(healthGetHealth(), /Call configureSdk/);
  for (const url of [
    "",
    "/api",
    "file:///api",
    "https://api.test/?key=value",
    "https://api.test/#fragment",
  ]) {
    assert.throws(() => configureSdk(url));
  }
});

test("the plain client uses the configured API URL and preserves the HTTP response", async (t) => {
  const server = createServer((request, response) => {
    assert.equal(request.method, "GET");
    assert.equal(request.url, "/api/health");
    response.writeHead(200, {
      "Content-Type": "application/json",
      "X-Request-Id": "sdk-health",
    });
    response.end(JSON.stringify({ status: "ok" }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));

  configureSdk(`http://127.0.0.1:${server.address().port}/api/`);
  const response = await healthGetHealth();

  assert.equal(response.status, 200);
  assert.deepEqual(response.data, { status: "ok" });
  assert.equal(response.headers.get("x-request-id"), "sdk-health");

  const queryClient = new QueryClient();
  t.after(() => queryClient.clear());
  const queryResponse = await queryClient.fetchQuery(
    getHealthGetHealthQueryOptions(),
  );
  assert.deepEqual(queryResponse.data, response.data);
  assert.equal(queryResponse.status, 200);
  assert.equal(queryResponse.headers.get("x-request-id"), "sdk-health");
});

test("HTTP failures reject for both clients and put React Query in its error state", async (t) => {
  const server = createServer((request, response) => {
    const status = Number(request.headers["x-error-status"]);
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(
      status === 503 ? JSON.stringify({ message: "unavailable" }) : "",
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  configureSdk(`http://127.0.0.1:${server.address().port}`);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  t.after(() => queryClient.clear());

  for (const status of [503, 500]) {
    const options = { headers: { "x-error-status": String(status) } };
    const expected = {
      status,
      info: status === 503 ? { message: "unavailable" } : {},
    };
    await assert.rejects(healthGetHealth(options), expected);
    const queryOptions = getHealthGetHealthQueryOptions({ fetch: options });
    await assert.rejects(queryClient.fetchQuery(queryOptions), expected);
    assert.equal(
      queryClient.getQueryState(queryOptions.queryKey).status,
      "error",
    );
  }

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(healthGetHealth({ signal: controller.signal }), {
    name: "AbortError",
  });
});
