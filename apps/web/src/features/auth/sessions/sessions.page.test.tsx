import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { afterEach, expect, test, vi } from "vitest";
import { getRouter } from "../../../router";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("devices identify the current session and revoke another device without rendering its credential", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com");
  const user = {
    id: "alice",
    name: "Alice",
    email: "alice@example.com",
    emailVerified: true,
  };
  const now = new Date().toISOString();
  const current = {
    id: "current",
    token: "private-current-token",
    userId: user.id,
    userAgent: "Current browser",
    createdAt: now,
    updatedAt: now,
    expiresAt: now,
  };
  const other = {
    ...current,
    id: "other",
    token: "private-other-token",
    userAgent: "Other browser",
  };
  let devices = [current, other];
  let deviceReads = 0;
  let finishRefresh!: (response: Response) => void;
  const staleRefresh = new Promise<Response>((resolve) => {
    finishRefresh = resolve;
  });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url).endsWith("/list-sessions")) {
      if (++deviceReads === 2) return staleRefresh;
      return Response.json(devices);
    }
    if (String(url).endsWith("/revoke-session")) {
      expect(JSON.parse(String(init.body))).toEqual({ token: other.token });
      devices = [current];
      return Response.json({ status: true });
    }
    return Response.json({ user, session: current });
  });
  const router = getRouter({ readIdentity: async () => user });
  router.update({
    history: createMemoryHistory({ initialEntries: ["/sessions"] }),
    context: router.options.context,
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { name: "Sessions and devices" });
  await screen.findByText("Other browser");
  expect(screen.getByText("This device")).toBeTruthy();
  expect(document.body.textContent).not.toContain("private-");
  fireEvent.focus(window);
  await waitFor(() => expect(deviceReads).toBe(2));
  fireEvent.click(screen.getByRole("button", { name: "Revoke Other browser" }));
  await waitFor(() => expect(screen.queryByText("Other browser")).toBeNull());
  await act(async () => {
    finishRefresh(Response.json([current, other]));
    await staleRefresh;
  });
  expect(screen.queryByText("Other browser")).toBeNull();
  expect(screen.getByText("Current browser")).toBeTruthy();
});

test("a stale session shows a safe reauthentication action instead of raw API failure", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com");
  vi.stubGlobal("fetch", async () =>
    Response.json(
      { code: "SESSION_NOT_FRESH", message: "private SQL detail" },
      { status: 403 },
    ),
  );
  const router = getRouter({
    readIdentity: async () => ({
      id: "alice",
      name: "Alice",
      email: "alice@example.com",
      emailVerified: true,
    }),
  });
  router.update({
    history: createMemoryHistory({ initialEntries: ["/sessions"] }),
    context: router.options.context,
  });
  render(<RouterProvider router={router} />);
  const link = await screen.findByRole("link", { name: "Sign in again" });
  expect(link.getAttribute("href")).toContain("/sign-in");
  expect(link.getAttribute("href")).toContain("returnTo");
  expect(document.body.textContent).not.toContain("private SQL detail");
});

test("focus refreshes revoked devices and replacing the identity removes the previous user's devices", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com");
  let user = {
    id: "alice",
    name: "Alice",
    email: "alice@example.com",
    emailVerified: true,
  };
  const now = new Date().toISOString();
  const current = {
    id: "current",
    token: "private-token",
    userId: user.id,
    userAgent: "Alice browser",
    createdAt: now,
    updatedAt: now,
    expiresAt: now,
  };
  let devices = [
    current,
    { ...current, id: "other", userAgent: "Other browser" },
  ];
  let finishRevocation!: (response: Response) => void;
  const revocation = new Promise<Response>((resolve) => {
    finishRevocation = resolve;
  });
  vi.stubGlobal("fetch", async (url: string) => {
    if (String(url).endsWith("/revoke-session")) return revocation;
    return String(url).endsWith("/list-sessions")
      ? Response.json(devices)
      : Response.json({ user, session: devices[0] });
  });
  const router = getRouter({ readIdentity: async () => user });
  router.update({
    history: createMemoryHistory({ initialEntries: ["/sessions"] }),
    context: router.options.context,
  });
  render(<RouterProvider router={router} />);
  await screen.findByText("Other browser");
  devices = [current];
  fireEvent.focus(window);
  await waitFor(() => expect(screen.queryByText("Other browser")).toBeNull());
  expect(await screen.findByText("Alice browser")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Revoke Alice browser" }));
  user = { ...user, id: "bob", name: "Bob", email: "bob@example.com" };
  devices = [
    { ...current, id: "bob-current", userId: "bob", userAgent: "Bob browser" },
  ];
  fireEvent.focus(window);
  await screen.findByText("Bob browser");
  expect(screen.queryByText("Alice browser")).toBeNull();
  await act(async () => {
    finishRevocation(Response.json({ message: "Revoked" }, { status: 401 }));
    await revocation;
  });
  expect(router.state.location.pathname).toBe("/sessions");
  expect(screen.getByText("Bob browser")).toBeDefined();
});

test("revoking the current device still clears private state if focus refreshes before the response", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com");
  const user = {
    id: "alice",
    name: "Alice",
    email: "alice@example.com",
    emailVerified: true,
  };
  const now = new Date().toISOString();
  const current = {
    id: "current",
    token: "private-token",
    userId: user.id,
    userAgent: "Current browser",
    createdAt: now,
    updatedAt: now,
    expiresAt: now,
  };
  let authenticated = true;
  let reads = 0;
  let complete!: (response: Response) => void;
  const revoked = new Promise<Response>((resolve) => {
    complete = resolve;
  });
  vi.stubGlobal("fetch", async (url: string) => {
    if (String(url).endsWith("/revoke-session")) return revoked;
    if (String(url).endsWith("/list-sessions")) {
      reads++;
      return Response.json([current]);
    }
    return Response.json(authenticated ? { user, session: current } : null);
  });
  const router = getRouter({
    readIdentity: async () => (authenticated ? user : null),
  });
  router.update({
    history: createMemoryHistory({ initialEntries: ["/sessions"] }),
    context: router.options.context,
  });
  render(<RouterProvider router={router} />);
  await screen.findByText("Current browser");
  router.options.context.queryClient.setQueryData(["private"], "private data");
  fireEvent.click(
    screen.getByRole("button", { name: "Revoke Current browser" }),
  );
  fireEvent.focus(window);
  await waitFor(() => expect(reads).toBeGreaterThan(1));
  await act(async () => {
    authenticated = false;
    complete(Response.json({ status: true }));
    await revoked;
  });
  await screen.findByRole("heading", { name: "Sign in" });
  expect(
    router.options.context.queryClient.getQueryCache().getAll(),
  ).toHaveLength(0);
});
