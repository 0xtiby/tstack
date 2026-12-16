import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { QueryObserver } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { getRouter } from "../../../router";
import { getAuthClient } from "../session";
import { readIdentity } from "../identity";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("sign-in keeps API errors safe and opens a protected account after success", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com/api");
  let signedIn = false;
  let attempts = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(init.credentials).toBe("include");
    if (String(url).endsWith("/sign-out")) {
      signedIn = false;
      return Response.json({ success: true });
    }
    if (String(url).endsWith("/sign-in/email")) {
      attempts++;
      signedIn = attempts > 1;
      return Response.json(
        signedIn
          ? { token: "never-serialize", user: { id: "alice" } }
          : {
              message: "secret SQL details",
              code: "INVALID_EMAIL_OR_PASSWORD",
            },
        { status: signedIn ? 200 : 401 },
      );
    }
    return Response.json(
      signedIn
        ? {
            user: {
              id: "alice",
              name: "Alice",
              email: "alice@example.com",
              emailVerified: true,
            },
            session: { token: "never-serialize" },
          }
        : null,
    );
  });
  const router = getRouter({
    readIdentity: () => readIdentity(getAuthClient()),
  });
  router.update({
    ...router.options,
    history: createMemoryHistory({
      initialEntries: [
        "/account",
        "/sign-in?returnTo=https://attacker.test&verified=1",
      ],
    }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  expect(
    await screen.findByText("Email verified. You can now sign in."),
  ).toBeDefined();
  fireEvent.change(await screen.findByLabelText("Email"), {
    target: { value: "alice@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "test-password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Email or password is incorrect.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(
    await screen.findByRole("heading", { name: "Your account" }),
  ).toBeDefined();
  expect(screen.getByText("alice@example.com")).toBeDefined();
  await waitFor(() => expect(router.state.location.pathname).toBe("/account"));
  expect(document.body.textContent).not.toContain("never-serialize");
  const queryClient = router.options.context.queryClient;
  queryClient.setQueryData(["private-records"], ["Alice's records"]);
  let finish!: (value: string) => void;
  const pending = queryClient
    .fetchQuery({
      queryKey: ["late-private-record"],
      queryFn: () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    })
    .catch(() => undefined);
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeDefined();
  finish("late Alice data");
  await pending;
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  router.history.back();
  await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
  expect(screen.queryByText("alice@example.com")).toBeNull();
  queryClient.clear();
});

test("a protected-query 401 purges private state and returns to sign-in", async () => {
  const router = getRouter({
    readIdentity: async () => ({
      id: "bob",
      name: "Bob",
      email: "bob@example.com",
      emailVerified: true,
    }),
  });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/account"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  expect(await screen.findByText("bob@example.com")).toBeDefined();
  const queries = router.options.context.queryClient;
  queries.setQueryData(["private-records"], ["Bob's records"]);
  const protectedRequest = vi.fn(async () => {
    throw Object.assign(new Error(), { status: 401 });
  });
  const protectedQuery = new QueryObserver(queries, {
    queryKey: ["protected-record"],
    queryFn: protectedRequest,
  });
  const unsubscribe = protectedQuery.subscribe(() => {});
  expect(await screen.findByRole("heading", { name: "Sign in" })).toBeDefined();
  expect(protectedRequest).toHaveBeenCalledTimes(1);
  unsubscribe();
  expect(queries.getQueryCache().getAll()).toHaveLength(0);
  expect(screen.queryByText("bob@example.com")).toBeNull();
});
