import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { attachRouterServerSsrUtils } from "@tanstack/react-router/ssr/server";
import { configureSdk } from "@tstack/sdk";
import { getHealthGetHealthQueryOptions } from "@tstack/sdk/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { HealthPage } from "./features/health/components/screens/health-page";
import { getRouter } from "./router";

afterEach(cleanup);

test("the health screen reuses SSR data without fetching again during hydration", async () => {
  configureSdk("https://api.example.test");
  vi.stubGlobal("document", undefined);
  const server = getRouter();
  vi.unstubAllGlobals();
  const browser = getRouter();
  const options = getHealthGetHealthQueryOptions();
  vi.stubGlobal("fetch", () => {
    throw new Error("Fresh SSR data must not be fetched again");
  });

  try {
    server.options.context.queryClient.setQueryData(options.queryKey, {
      data: { status: "ok" },
      status: 200,
      headers: new Headers(),
    });
    attachRouterServerSsrUtils({ router: server, manifest: undefined });
    const payload = await server.options.dehydrate!();
    server.serverSsr!.setRenderFinished();
    await browser.options.hydrate!(payload);

    const Provider = browser.options.Wrap!;
    render(
      <Provider>
        <HealthPage />
      </Provider>,
    );
    expect(
      await screen.findByRole("heading", { name: "API health" }),
    ).toBeDefined();
    expect(screen.getByText("ok")).toBeDefined();
    expect(
      await browser.options.context.queryClient.fetchQuery(options),
    ).toMatchObject({ data: { status: "ok" } });
  } finally {
    server.serverSsr?.cleanup();
    browser.options.context.queryClient.clear();
    vi.unstubAllGlobals();
  }
});

test("retrying a failed health page reloads data after the API recovers", async () => {
  configureSdk("https://api.example.test");
  let healthy = false;
  vi.stubGlobal("fetch", async () =>
    Response.json(healthy ? { status: "ok" } : { message: "Unavailable" }, {
      status: healthy ? 200 : 503,
    }),
  );
  const router = getRouter();
  router.options.context.queryClient.setDefaultOptions({
    queries: { retry: false },
  });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/health"] }),
  });

  try {
    await router.load();
    render(<RouterProvider router={router} />);
    const retry = await screen.findByRole("button", { name: "Try again" });
    healthy = true;
    fireEvent.click(retry);
    expect(await screen.findByText("ok")).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  } finally {
    cleanup();
    router.options.context.queryClient.clear();
    vi.unstubAllGlobals();
  }
});
