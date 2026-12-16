import { createIsomorphicFn } from "@tanstack/react-start";
import {
  createAuthClient,
  emailOTPClient,
  organizationClient,
} from "@tstack/sdk/auth";
import { authURL, readIdentity } from "./identity";

export function getAuthClient() {
  return createAuthClient({
    baseURL: authURL(import.meta.env.VITE_API_URL),
    plugins: [emailOTPClient(), organizationClient()],
    fetchOptions: {
      credentials: "include",
      cache: "no-store",
      redirect: "error",
    },
  });
}

export const loadCurrentIdentity = createIsomorphicFn()
  .server(async () => {
    const { getRequest, appendResponseHeader, setResponseHeader } =
      await import("@tanstack/react-start/server");
    const { readServerIdentity } = await import("./session.server");
    const responseHeaders = new Headers();
    try {
      const apiURL = import.meta.env.VITE_API_URL;
      const cookieName =
        import.meta.env.VITE_AUTH_COOKIE_NAME ||
        `${new URL(apiURL).protocol === "https:" ? "__Secure-" : ""}tstack-local.session_token`;
      return await readServerIdentity({
        apiURL,
        cookieName,
        request: getRequest(),
        responseHeaders,
      });
    } finally {
      setResponseHeader("cache-control", "private, no-store");
      appendResponseHeader("vary", "Cookie");
      for (const value of responseHeaders.getSetCookie())
        appendResponseHeader("set-cookie", value);
    }
  })
  .client(() => readIdentity(getAuthClient()));

// Return destinations are app routes, never a URL supplied to location.assign.
export function safeReturnPath(
  value: unknown,
): "/account" | "/sessions" | "/health" | "/" {
  return value === "/health" || value === "/" || value === "/sessions"
    ? value
    : "/account";
}

export const identityEvent = `tstack:identity:${import.meta.env.VITE_API_URL}:${import.meta.env.VITE_AUTH_COOKIE_NAME ?? "local"}`;

export function broadcastIdentityChange() {
  // Only an opaque signal crosses tabs. No user data or credentials in storage.
  try {
    localStorage.setItem(identityEvent, crypto.randomUUID());
  } catch {
    /* Storage may be disabled. Focus/navigation still revalidate. */
  }
}
