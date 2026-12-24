import assert from "node:assert/strict";
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { betterAuth } from "better-auth/minimal";
import { jwt } from "better-auth/plugins/jwt";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../src/features/auth/generated/schema.ts";
import {
  auth,
  type OAuthClientProvider,
  type StoredOAuthClientInformation,
  type StoredOAuthTokens,
} from "@modelcontextprotocol/client";
import type { Miniflare } from "miniflare";
import { messageBody } from "./mcp.ts";

const origin = "http://localhost";
const serverUrl = `${origin}/mcp`;

async function authorize(worker: Miniflare, cookie: string, selection: string) {
  let client: StoredOAuthClientInformation | undefined;
  let tokens: StoredOAuthTokens | undefined;
  let verifier = "";
  let authorization!: URL;
  let discovery: Awaited<
    ReturnType<NonNullable<OAuthClientProvider["discoveryState"]>>
  >;
  const redirectUrl = "http://127.0.0.1:9123/callback";
  const scope = "read write offline_access";
  const provider: OAuthClientProvider = {
    redirectUrl,
    saveDiscoveryState: (value) => {
      discovery = value;
    },
    discoveryState: () => discovery,
    clientMetadata: {
      client_name: "Notebook",
      redirect_uris: [redirectUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope,
    },
    clientInformation: () => client,
    saveClientInformation: (info) => {
      client = info;
    },
    tokens: () => tokens,
    saveTokens: (value) => {
      tokens = value;
    },
    codeVerifier: () => verifier,
    saveCodeVerifier: (value) => {
      verifier = value;
    },
    redirectToAuthorization: (url) => {
      authorization = url;
    },
  };
  const fetchFn: typeof fetch = async (input, init) => {
    const request = new Request(input, init);
    assert.equal(new URL(request.url).origin, origin);
    const result = await worker.dispatchFetch(request.url, {
      method: request.method,
      headers: Object.fromEntries(request.headers),
      body: request.body ? await request.text() : undefined,
    });
    return new Response(await result.text(), {
      status: result.status,
      headers: Object.fromEntries(result.headers),
    });
  };
  assert.equal(await auth(provider, { serverUrl, scope, fetchFn }), "REDIRECT");
  assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
  const login = await worker.dispatchFetch(authorization.href, {
    redirect: "manual",
    headers: { accept: "application/json" },
  });
  assert.equal(login.status, 200);
  const page = new URL(((await login.json()) as { url: string }).url);
  assert.equal(page.pathname, "/consent");
  const oauth_query = page.search.slice(1);
  const post = (path: string, body: object) =>
    worker.dispatchFetch(`${origin}/api/auth/oauth2/${path}`, {
      method: "POST",
      headers: {
        cookie,
        origin,
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({ oauth_query, ...body }),
    });
  const identity = await post("public-client-prelogin", {
    client_id: client!.client_id,
  });
  assert.equal(identity.status, 200);
  assert.equal(
    ((await identity.json()) as { client_name: string }).client_name,
    "Notebook",
  );
  for (const empty of ["", undefined, "offline_access"])
    assert.equal(
      (await post("consent", { accept: true, scope: empty })).status,
      400,
    );
  const denied = await post("consent", { accept: false });
  assert.equal(
    new URL(((await denied.json()) as { url: string }).url).searchParams.get(
      "error",
    ),
    "access_denied",
  );
  const accepted = await post("consent", { accept: true, scope: selection });
  assert.equal(accepted.status, 200);
  const callback = new URL(((await accepted.json()) as { url: string }).url);
  assert.equal(callback.origin + callback.pathname, redirectUrl);
  const authorizationCode = callback.searchParams.get("code");
  assert.ok(authorizationCode);
  assert.equal(
    await auth(provider, {
      serverUrl,
      authorizationCode,
      iss: callback.searchParams.get("iss") ?? undefined,
      fetchFn,
    }),
    "AUTHORIZED",
  );
  const token = await provider.tokens();
  assert.ok(token);
  const claims = JSON.parse(
    Buffer.from(token.access_token.split(".")[1]!, "base64url").toString(),
  );
  assert.equal(claims.aud, serverUrl);
  assert.equal(claims.exp - claims.iat, 300);
  assert.equal(claims.scope, selection);
  return { token, clientId: client!.client_id };
}

export async function checkDelegation(
  worker: Miniflare,
  db: Awaited<ReturnType<Miniflare["getD1Database"]>>,
  cookie: string,
  otherCookie: string,
  email: string,
  otherEmail: string,
  secret: string,
) {
  const call = (name?: string, token?: string) =>
    worker.dispatchFetch(serverUrl, {
      method: "POST",
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        ...(name
          ? { method: "tools/call", params: { name, arguments: {} } }
          : { method: "tools/list" }),
      }),
    });
  const denied = await call("read_note");
  assert.equal(denied.status, 401);
  assert.match(
    denied.headers.get("www-authenticate")!,
    /oauth-protected-resource\/mcp/,
  );
  const read = (await authorize(worker, cookie, "read")).token.access_token;
  const issuer = betterAuth({
    baseURL: origin,
    secret,
    database: drizzleAdapter(drizzle(db), { provider: "sqlite", schema }),
    plugins: [jwt()],
  });
  const payload = JSON.parse(
    Buffer.from(read.split(".")[1]!, "base64url").toString(),
  );
  const overlong = await issuer.api.signJWT({
    body: { payload: { ...payload, exp: payload.iat + 301 } },
  });
  assert.equal((await call("read_note", overlong.token)).status, 401);
  for (const aud of [
    serverUrl,
    `${origin}/account`,
    [serverUrl, `${origin}/account`],
  ]) {
    const signed = await issuer.api.signJWT({
      body: { payload: { ...payload, aud } },
    });
    assert.equal(
      (await call("read_note", signed.token)).status,
      aud === serverUrl ? 200 : 401,
    );
  }
  const write = (await authorize(worker, cookie, "write")).token.access_token;
  const other = (await authorize(worker, otherCookie, "read")).token
    .access_token;
  for (const token of [undefined, read, write]) {
    const list = await messageBody(await call(undefined, token));
    assert.deepEqual(
      list.result.tools.map((tool: { name: string }) => tool.name).sort(),
      ["delete_note", "health", "private_note", "read_note", "write_note"],
    );
  }
  for (const [name, token] of [
    ["read_note", write],
    ["write_note", read],
    ["delete_note", read],
  ]) {
    const response = await call(name, token);
    assert.equal(response.status, 403);
    assert.match(
      response.headers.get("www-authenticate")!,
      /insufficient_scope/,
    );
  }
  const run = async (name: string, token: string) =>
    (await messageBody(await call(name, token))).result;
  assert.deepEqual(
    await Promise.all(
      [read, other].map(
        async (token) => (await run("read_note", token)).content[0].text,
      ),
    ),
    [email, otherEmail],
  );
  assert.equal((await run("write_note", write)).content[0].text, "saved");
  assert.equal((await run("delete_note", write)).content[0].text, "deleted");
  const forbidden = await call("private_note", other);
  assert.equal(forbidden.status, 200);
  assert.equal(forbidden.headers.has("www-authenticate"), false);
  const rest = await worker.dispatchFetch(`${origin}/private-note`, {
    headers: { cookie: otherCookie },
  });
  assert.equal(rest.status, 403);
  const result = (await messageBody(forbidden)).result;
  assert.equal(result.isError, true);
  assert.equal(result.content[0].text, await rest.text());
  const { token, clientId } = await authorize(
    worker,
    cookie,
    "read write offline_access",
  );
  assert.ok(token.refresh_token);
  const refresh = (value: string) =>
    worker.dispatchFetch(`${origin}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: value,
        client_id: clientId,
        resource: serverUrl,
      }).toString(),
    });
  const first = await refresh(token.refresh_token);
  assert.equal(first.status, 200);
  const rotated = (await first.json()) as StoredOAuthTokens;
  assert.ok(rotated.refresh_token);
  assert.equal((await call("write_note", rotated.access_token)).status, 200);
  const [racing] = await Promise.all([
    refresh(rotated.refresh_token),
    db
      .prepare(`UPDATE oauth_consent SET scopes='["read"]' WHERE client_id=?`)
      .bind(clientId)
      .run(),
  ]);
  if (racing.ok) {
    const next = (await racing.json()) as StoredOAuthTokens;
    assert.ok(next.refresh_token);
    assert.equal((await refresh(next.refresh_token)).status, 400);
    assert.equal((await call("write_note", next.access_token)).status, 401);
  } else assert.equal(racing.status, 400);
  assert.equal((await refresh(rotated.refresh_token)).status, 400);
  assert.equal((await call("write_note", rotated.access_token)).status, 401);
}
