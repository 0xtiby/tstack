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
import { readIdentity } from "../identity";
import { getAuthClient } from "../session";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("email code sign-in keeps errors safe, clears private state and opens the protected account", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com");
  let signedIn = false;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(init.credentials).toBe("include");
    if (String(url).endsWith("/email-otp/send-verification-otp")) {
      expect(JSON.parse(String(init.body))).toEqual({
        email: "otp@example.com",
        type: "sign-in",
      });
      return Response.json({ success: true });
    }
    if (String(url).endsWith("/sign-in/email-otp")) {
      signedIn = JSON.parse(String(init.body)).otp === "012345";
      return Response.json(
        signedIn
          ? { token: "private-session-token", user: { id: "otp" } }
          : { message: "private SQL details", code: "INVALID_OTP" },
        { status: signedIn ? 200 : 400 },
      );
    }
    return Response.json(
      signedIn
        ? {
            user: {
              id: "otp",
              name: "OTP user",
              email: "otp@example.com",
              emailVerified: true,
            },
            session: { token: "private-session-token" },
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
      initialEntries: ["/sign-in-code?returnTo=https://attacker.test"],
    }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  fireEvent.change(await screen.findByLabelText("Email"), {
    target: { value: "otp@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send sign-in code" }));
  expect(await screen.findByRole("status")).toHaveProperty(
    "textContent",
    "Check your inbox for a six-digit code. It expires in five minutes.",
  );
  fireEvent.change(screen.getByLabelText("Sign-in code"), {
    target: { value: "999999" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify and sign in" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "The code is invalid or expired. Try again or request another code.",
  );
  router.options.context.queryClient.setQueryData(
    ["private-old-user"],
    "old identity",
  );
  fireEvent.change(screen.getByLabelText("Sign-in code"), {
    target: { value: "012345" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verify and sign in" }));
  expect(
    await screen.findByRole("heading", { name: "Your account" }),
  ).toBeDefined();
  await waitFor(() => expect(router.state.location.pathname).toBe("/account"));
  expect(
    router.options.context.queryClient.getQueryCache().getAll(),
  ).toHaveLength(0);
  expect(document.body.textContent).not.toMatch(
    /private-session-token|private SQL|old identity/,
  );
});

test("delivery and resend failures keep safe feedback and allow changing the email", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com");
  let sends = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    if (String(url).endsWith("/email-otp/send-verification-otp")) {
      sends++;
      return Response.json(
        sends === 2
          ? { success: true }
          : { message: "private provider failure" },
        { status: sends === 1 ? 503 : sends === 2 ? 200 : 429 },
      );
    }
    return Response.json(null);
  });
  const router = getRouter({ readIdentity: async () => null });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/sign-in-code"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  fireEvent.change(await screen.findByLabelText("Email"), {
    target: { value: "delivery@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send sign-in code" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Authentication is unavailable. Please try again.",
  );
  expect(screen.queryByLabelText("Sign-in code")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Send sign-in code" }));
  fireEvent.change(await screen.findByLabelText("Sign-in code"), {
    target: { value: "999999" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send another code" }));
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Please wait at least one minute before requesting another code, or try again later.",
  );
  expect(screen.getByLabelText("Sign-in code")).toHaveProperty(
    "value",
    "999999",
  );
  fireEvent.click(screen.getByRole("button", { name: "Use another email" }));
  expect(await screen.findByLabelText("Email")).toHaveProperty(
    "value",
    "delivery@example.com",
  );
  expect(screen.queryByLabelText("Sign-in code")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(document.body.textContent).not.toContain("private provider failure");
  expect(router.state.location.search).not.toHaveProperty("email");
  expect(router.state.location.search).not.toHaveProperty("otp");
});
