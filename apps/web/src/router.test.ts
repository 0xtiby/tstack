// @vitest-environment node
import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test } from "vitest";
import { createMemoryHistory } from "@tanstack/react-router";
import { configureSdk } from "@tstack/sdk";
import { getRouter } from "./router";

test("SSR requests cannot read or overwrite each other's query data", () => {
  const first = getRouter().options.context.queryClient;
  const second = getRouter().options.context.queryClient;

  first.setQueryData(["request"], { value: "first request" });
  expect(second.getQueryData(["request"])).toBeUndefined();
  second.setQueryData(["request"], { value: "second request" });
  expect(first.getQueryData(["request"])).toEqual({ value: "first request" });
  expect(second.getQueryData(["request"])).toEqual({ value: "second request" });

  first.clear();
  second.clear();
});

test("the health route loads its API response before rendering", async () => {
  const api = createServer((request, response) => {
    expect(request.url).toBe("/api/health");
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: "ok" }));
  });
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  const address = api.address();
  if (!address || typeof address === "string")
    throw new Error("Missing API address");
  const apiUrl = `http://127.0.0.1:${address.port}/api`;
  configureSdk(apiUrl);
  const router = getRouter();
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/health"] }),
  });
  try {
    await router.load();
    expect(router.state.matches.at(-1)?.routeId).toBe("/health");
    expect(router.state.matches.at(-1)?.status).toBe("success");
    expect(
      router.options.context.queryClient.getQueryData([`${apiUrl}/health`]),
    ).toMatchObject({ data: { status: "ok" }, status: 200 });
  } finally {
    router.options.context.queryClient.clear();
    await new Promise<void>((resolve) => api.close(() => resolve()));
  }
});
