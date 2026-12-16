import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { configureSdk } from "@tstack/sdk";
import { routeTree } from "./generated/route-tree";
import { createIdentityState } from "./features/auth/identity-state";
import { loadCurrentIdentity } from "./features/auth/session";

if (import.meta.env.VITE_API_URL) configureSdk(import.meta.env.VITE_API_URL);

function isUnauthorized(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 401
  );
}

export function getRouter({ readIdentity = loadCurrentIdentity } = {}) {
  const onError = (error: unknown) => {
    if (isUnauthorized(error)) {
      identity.reset();
      void router.navigate({ to: "/sign-in", replace: true });
    }
  };
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failures, error) =>
          !isUnauthorized(error) &&
          failures < (typeof window === "undefined" ? 0 : 3),
      },
    },
  });
  const identity = createIdentityState(readIdentity, () => {
    queryClient.clear();
    router.clearCache();
  });
  const router = createRouter({
    routeTree,
    context: { queryClient, identity },
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
  });

  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
