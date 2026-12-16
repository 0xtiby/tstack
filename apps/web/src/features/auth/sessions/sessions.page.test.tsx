import {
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
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (String(url).endsWith("/list-sessions")) return Response.json(devices);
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
  fireEvent.click(screen.getByRole("button", { name: "Revoke Other browser" }));
  await waitFor(() => expect(screen.queryByText("Other browser")).toBeNull());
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
