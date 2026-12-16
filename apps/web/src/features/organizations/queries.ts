import { queryOptions } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getAuthClient } from "../auth/session";

export const organizationClientForRequest = createIsomorphicFn()
  .server(async () => {
    const { getRequest, appendResponseHeader, setResponseHeader } =
      await import("@tanstack/react-start/server");
    const { createServerAuthClient } = await import("../auth/session.server");
    const apiURL = import.meta.env.VITE_API_URL;
    const responseHeaders = new Headers();
    const client = createServerAuthClient({
      apiURL,
      cookieName:
        import.meta.env.VITE_AUTH_COOKIE_NAME ||
        `${new URL(apiURL).protocol === "https:" ? "__Secure-" : ""}tstack-local.session_token`,
      request: getRequest(),
      responseHeaders,
    });
    return {
      client,
      publishHeaders: () => {
        setResponseHeader("cache-control", "private, no-store");
        appendResponseHeader("vary", "Cookie");
        for (const cookie of responseHeaders.getSetCookie())
          appendResponseHeader("set-cookie", cookie);
      },
    };
  })
  .client(async () => ({ client: getAuthClient(), publishHeaders: () => {} }));

export const organizationsOptions = (userId: string) =>
  queryOptions({
    queryKey: ["organizations", userId],
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      const { client, publishHeaders } = await organizationClientForRequest();
      try {
        const [list, configuration] = await Promise.all([
          client.organization.list(),
          client.$fetch<{ collaborationEnabled: boolean }>(
            "/organization/configuration",
          ),
        ]);
        if (
          list.error ||
          configuration.error ||
          !list.data ||
          !configuration.data
        ) {
          throw Object.assign(new Error("Organizations unavailable"), {
            status: (list.error ?? configuration.error)?.status,
          });
        }
        return { organizations: list.data, ...configuration.data };
      } finally {
        publishHeaders();
      }
    },
  });

export const organizationOptions = (userId: string, organizationId: string) =>
  queryOptions({
    queryKey: ["organizations", userId, organizationId],
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      const { client, publishHeaders } = await organizationClientForRequest();
      try {
        const { data, error } = await client.organization.getFullOrganization({
          query: { organizationId },
        });
        if (error || !data)
          throw Object.assign(new Error("Organization unavailable"), {
            status: error?.status,
          });
        return data;
      } finally {
        publishHeaders();
      }
    },
  });
