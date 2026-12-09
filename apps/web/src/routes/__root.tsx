import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Link,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import "../styles.css";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    head: () => ({
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { title: "TStack | Web" },
        {
          name: "description",
          content: "A starting point for your application.",
        },
      ],
    }),
    shellComponent: Document,
    component: Layout,
    pendingComponent: () => <p role="status">Loading…</p>,
    errorComponent: ({ reset }) => (
      <section role="alert">
        <h1>Something went wrong</h1>
        <p>Please try again.</p>
        <button type="button" onClick={reset}>
          Try again
        </button>
      </section>
    ),
    notFoundComponent: () => (
      <section>
        <h1>Page not found</h1>
        <p>This page does not exist.</p>
        <Link to="/">Back to home</Link>
      </section>
    ),
  },
);

function Layout() {
  return (
    <>
      <header>
        <nav aria-label="Main navigation">
          <Link to="/">Home</Link>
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
    <html lang="en">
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
