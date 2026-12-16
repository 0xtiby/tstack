import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";

test("the auth entrypoint exposes the official client separately from business operations", async (t) => {
  const { createAuthClient } = await import("@tstack/sdk/auth");
  const requests = [];
  const api = createServer((request, response) => {
    requests.push([request.method, request.url]);
    response.setHeader("Content-Type", "application/json");
    response.end("null");
  });
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  t.after(() => new Promise((resolve) => api.close(resolve)));
  const auth = createAuthClient({
    baseURL: `http://127.0.0.1:${api.address().port}/api/auth`,
  });
  assert.equal((await auth.getSession()).data, null);
  assert.deepEqual(requests, [["GET", "/api/auth/get-session"]]);
});
