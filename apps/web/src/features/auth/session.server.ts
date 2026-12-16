import { createAuthClient, organizationClient } from "@tstack/sdk/auth";
import { authURL, readIdentity } from "./identity";

export function createServerAuthClient({
  apiURL,
  cookieName,
  request,
  responseHeaders,
}: {
  apiURL: string;
  cookieName: string;
  request: Request;
  responseHeaders: Headers;
}) {
  responseHeaders.set("cache-control", "private, no-store");
  responseHeaders.set("vary", "Cookie");
  const cookie =
    request.headers
      .get("cookie")
      ?.split(";")
      .map((part) => part.trim())
      .filter((part) => part.slice(0, part.indexOf("=")) === cookieName)
      .join("; ") ?? "";
  const client = createAuthClient({
    baseURL: authURL(apiURL),
    plugins: [organizationClient()],
    fetchOptions: {
      customFetchImpl: async (input, init) => {
        const response = await fetch(input, {
          ...init,
          headers: cookie ? { cookie } : {},
          redirect: "error",
          cache: "no-store",
        });
        for (const value of response.headers.getSetCookie())
          responseHeaders.append("set-cookie", value);
        return response;
      },
    },
  });
  return client;
}

export async function readServerIdentity(
  options: Parameters<typeof createServerAuthClient>[0],
) {
  return readIdentity(createServerAuthClient(options));
}
