import type { createAuthClient } from "@tstack/sdk/auth";

export interface Identity {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
}

export async function readIdentity(
  client: ReturnType<typeof createAuthClient>,
): Promise<Identity | null> {
  const { data, error } = await client.getSession();
  if (error) {
    if (error.status === 401) return null;
    throw new Error("Identity unavailable");
  }
  if (!data) return null;
  const { id, name, email, emailVerified } = data.user;
  return { id, name, email, emailVerified };
}

export function authURL(apiURL: string) {
  const url = new URL(apiURL);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Invalid API URL");
  }
  return new URL("/api/auth", url).href;
}
