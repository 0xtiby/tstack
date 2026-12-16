// @vitest-environment node
import { expect, test, vi } from "vitest";
import { readServerIdentity } from "./session.server";

test("concurrent SSR identities forward only their session cookie and retain distinct renewal cookies", async () => {
  const requests: { cookie: string | null; url: string }[] = [];
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const cookie = new Headers(init.headers).get("cookie");
    requests.push({ cookie, url: String(input) });
    await new Promise((resolve) =>
      setTimeout(resolve, cookie?.includes("alice") ? 15 : 0),
    );
    const name = cookie?.includes("alice") ? "Alice" : "Bob";
    expect(init.redirect).toBe("error");
    expect(init.cache).toBe("no-store");
    return Response.json(
      {
        user: {
          id: name,
          name,
          email: `${name}@example.com`,
          emailVerified: true,
        },
        session: { token: `private-${name}`, id: `session-${name}` },
      },
      {
        headers: [
          [
            "Set-Cookie",
            `staging.session_token=${name}; HttpOnly; Secure; SameSite=Lax`,
          ],
          [
            "Set-Cookie",
            "old=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
          ],
        ],
      },
    );
  });
  try {
    const headers = [new Headers(), new Headers()];
    const identities = await Promise.all(
      ["alice", "bob"].map((name, i) =>
        readServerIdentity({
          apiURL: "https://api.example.com/api",
          cookieName: "staging.session_token",
          request: new Request(`https://untrusted-host.test/account`, {
            headers: {
              cookie: `analytics=secret; staging.session_token=${name}; production.session_token=other`,
              authorization: "Bearer unrelated",
            },
          }),
          responseHeaders: headers[i]!,
        }),
      ),
    );
    expect(identities.map((identity) => identity?.name)).toEqual([
      "Alice",
      "Bob",
    ]);
    expect(requests).toEqual(
      expect.arrayContaining(
        ["alice", "bob"].map((name) => ({
          cookie: `staging.session_token=${name}`,
          url: "https://api.example.com/api/auth/get-session",
        })),
      ),
    );
    expect(headers[0]!.getSetCookie()).toHaveLength(2);
    expect(headers[1]!.getSetCookie()).toHaveLength(2);
    expect(headers[0]!.getSetCookie()[0]).toContain("Alice");
    expect(headers[1]!.getSetCookie()[0]).toContain("Bob");
    expect(headers[0]!.get("cache-control")).toContain("no-store");
    expect(JSON.stringify(identities)).not.toMatch(/token|session-|private-/);
  } finally {
    vi.unstubAllGlobals();
  }
});

test("an API outage is an error, while an expired session is anonymous", async () => {
  const options = {
    apiURL: "https://api.example.com",
    cookieName: "local.session_token",
    request: new Request("https://app.example.com/account"),
    responseHeaders: new Headers(),
  };
  try {
    vi.stubGlobal("fetch", async () =>
      Response.json({ message: "private upstream details" }, { status: 503 }),
    );
    await expect(readServerIdentity(options)).rejects.toThrow(
      "Identity unavailable",
    );
    vi.stubGlobal("fetch", async () => Response.json(null, { status: 401 }));
    await expect(readServerIdentity(options)).resolves.toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
