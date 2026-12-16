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
  window.history.replaceState(null, "", "/");
});

test("recovery requests stay neutral and reset tokens leave the URL and private state", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com");
  const requests: Array<{ url: string; body: Record<string, string> }> = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    requests.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return Response.json({ status: true });
  });
  const router = getRouter({ readIdentity: async () => null });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/forgot-password"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  fireEvent.change(await screen.findByLabelText("Email"), {
    target: { value: "unknown@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
  expect(await screen.findByRole("status")).toHaveProperty(
    "textContent",
    expect.stringContaining("If an account exists"),
  );
  expect(requests[0].body).toEqual({
    email: "unknown@example.com",
    redirectTo: `${window.location.origin}/reset-password`,
  });
  window.history.replaceState(
    null,
    "",
    "/reset-password#token=private-reset-token",
  );
  router.options.context.queryClient.setQueryData(
    ["private"],
    "previous-user-data",
  );
  await router.navigate({ to: "/reset-password" });
  fireEvent.change(await screen.findByLabelText("New password"), {
    target: { value: "my-recovered-password" },
  });
  await waitFor(() => expect(window.location.hash).toBe(""));
  expect(document.body.textContent).not.toContain("private-reset-token");
  fireEvent.click(screen.getByRole("button", { name: "Reset password" }));
  expect(await screen.findByRole("status")).toHaveProperty(
    "textContent",
    expect.stringContaining("Password reset"),
  );
  expect(requests[1].body).toEqual({
    newPassword: "my-recovered-password",
    token: "private-reset-token",
  });
  expect(
    router.options.context.queryClient.getQueryCache().getAll(),
  ).toHaveLength(0);
  window.history.replaceState(null, "", "/reset-password#token=reopened-token");
  fireEvent(window, new HashChangeEvent("hashchange"));
  expect(await screen.findByLabelText("New password")).toBeDefined();
  expect(screen.queryByText(/All previous sessions have ended/)).toBeNull();
  expect(window.location.hash).toBe("");
});

test("account security handles stale proof safely and submits passwordless and email changes to the API", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com");
  const requests: Array<{ url: string; body: Record<string, string> }> = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    requests.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return requests.length === 1
      ? Response.json(
          { code: "SESSION_NOT_FRESH", message: "private upstream details" },
          { status: 403 },
        )
      : Response.json({ status: true });
  });
  const router = getRouter({
    readIdentity: async () => ({
      id: "alice",
      email: "old@example.com",
      name: "Alice",
      emailVerified: true,
    }),
  });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/account-security"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  fireEvent.change(await screen.findByLabelText("Current password"), {
    target: { value: "old-password" },
  });
  fireEvent.change(screen.getByLabelText("New password"), {
    target: { value: "a-new-password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Sign in again before changing your credentials.",
  );
  expect(document.body.textContent).not.toContain("private upstream details");
  fireEvent.change(screen.getByLabelText("Password action"), {
    target: { value: "add" },
  });
  expect(screen.queryByLabelText("Current password")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Add password" }));
  expect(await screen.findByText("Password saved.")).toBeDefined();
  expect(requests[1]).toEqual({
    url: "https://api.example.com/api/auth/set-password",
    body: { newPassword: "a-new-password" },
  });
  fireEvent.change(screen.getByLabelText("New email"), {
    target: { value: "replacement@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Change email" }));
  expect(
    await screen.findByText(/Your current email stays active/),
  ).toBeDefined();
  expect(requests[2].body).toEqual({
    newEmail: "replacement@example.com",
    callbackURL: `${window.location.origin}/account`,
  });
  expect(screen.getByText("old@example.com")).toBeDefined();
});

test("returning to account security rechecks a revoked session and clears private state", async () => {
  const user = {
    id: "alice",
    email: "alice@example.com",
    name: "Alice",
    emailVerified: true,
  };
  let active = true;
  const router = getRouter({
    readIdentity: async () => (active ? user : null),
  });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/account-security"] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { name: "Account security" });
  router.options.context.queryClient.setQueryData(["private"], "old data");
  active = false;
  fireEvent.focus(window);
  await screen.findByRole("heading", { name: "Sign in" });
  expect(screen.queryByText(user.email)).toBeNull();
  expect(
    router.options.context.queryClient.getQueryCache().getAll(),
  ).toHaveLength(0);
});
