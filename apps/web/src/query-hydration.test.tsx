import { cleanup, render, screen } from "@testing-library/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { attachRouterServerSsrUtils } from "@tanstack/react-router/ssr/server";
import { afterEach, expect, test, vi } from "vitest";
import { getRouter } from "./router";

afterEach(cleanup);

test("the router transfers SSR query data into its browser Query provider", async () => {
  vi.stubGlobal("document", undefined);
  const server = getRouter();
  vi.unstubAllGlobals();
  const browser = getRouter();
  const options = {
    queryKey: ["hydration-check"],
    queryFn: async (): Promise<string> => {
      throw new Error("Fresh SSR data must not be fetched again");
    },
    staleTime: Infinity,
  };

  try {
    server.options.context.queryClient.setQueryData(
      options.queryKey,
      "server-rendered value",
    );
    attachRouterServerSsrUtils({ router: server, manifest: undefined });
    const payload = await server.options.dehydrate!();
    server.serverSsr!.setRenderFinished();
    await browser.options.hydrate!(payload);

    function QueryValue() {
      const { data } = useSuspenseQuery(options);
      return <p>{data}</p>;
    }

    const Provider = browser.options.Wrap!;
    render(
      <Provider>
        <QueryValue />
      </Provider>,
    );
    expect(await screen.findByText("server-rendered value")).toBeDefined();
    expect(await browser.options.context.queryClient.fetchQuery(options)).toBe(
      "server-rendered value",
    );
  } finally {
    server.serverSsr?.cleanup();
    browser.options.context.queryClient.clear();
  }
});
