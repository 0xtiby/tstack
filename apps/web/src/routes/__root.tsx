import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Link,
  Outlet,
  Scripts,
  useRouter,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { createIdentityState } from "../features/auth/identity-state";
import { IdentityLifecycle } from "../features/auth/identity-lifecycle";
import { en } from "../i18n/en";
import "../styles.css";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  identity: ReturnType<typeof createIdentityState>;
}>()({
  headers: () => ({ "Cache-Control": "private, no-store", Vary: "Cookie" }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: en.pageTitle },
      {
        name: "description",
        content: en.home.description,
      },
    ],
  }),
  shellComponent: Document,
  component: Layout,
  pendingComponent: () => <p role="status">{en.pending}</p>,
  errorComponent: ErrorPage,
  notFoundComponent: () => (
    <section>
      <h1>{en.notFound.heading}</h1>
      <p>{en.notFound.description}</p>
      <Link to="/">{en.notFound.back}</Link>
    </section>
  ),
});

function ErrorPage() {
  const router = useRouter();

  return (
    <section role="alert">
      <h1>{en.error.heading}</h1>
      <p>{en.error.description}</p>
      <button type="button" onClick={() => void router.invalidate()}>
        {en.error.retry}
      </button>
    </section>
  );
}

function Layout() {
  return (
    <>
      <IdentityLifecycle />
      <header>
        <nav aria-label={en.navigation.main}>
          <Link to="/">{en.navigation.home}</Link>
          {" · "}
          <Link to="/health">{en.navigation.health}</Link>
          {" · "}
          <Link to="/account" preload={false}>
            {en.auth.account}
          </Link>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang={en.locale}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
