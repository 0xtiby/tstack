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

function clients(worker: Miniflare, cookie: string) {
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
  const account = (token: string) =>
    worker.dispatchFetch(`${origin}/account`, {
      headers: { authorization: `Bearer ${token}` },
    });
  const device = (path: string, body: object, session = cookie) =>
    worker.dispatchFetch(`${origin}/api/auth/device/${path}`, {
      method: "POST",
      headers: { origin, cookie: session, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const start = async () => {
    const response = await device("code", { client_id: "tstack-cli" }, "");
    assert.equal(response.status, 200);
    const data = (await response.json()) as {
      user_code: string;
      device_code: string;
      verification_uri: string;
    };
    assert.equal(data.verification_uri, `${origin}/device`);
    assert.match(data.user_code, /^[A-Z2-9]{8}$/);
    return data;
  };
  const exchange = (body: Record<string, string>) =>
    worker.dispatchFetch(`${origin}/api/auth/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: "tstack-cli",
        ...body,
      }).toString(),
    });
  const poll = (device_code: string) =>
    exchange({
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      device_code,
    });
  const review = async (user_code: string) => {
    const response = await worker.dispatchFetch(
      `${origin}/api/auth/device?user_code=${user_code}`,
      { headers: { cookie } },
    );
    assert.equal(response.status, 200);
    assert.equal(
      ((await response.json()) as { client_id: string }).client_id,
      "tstack-cli",
    );
  };
  return { call, account, device, start, exchange, poll, review };
}

export async function deletionGrants(worker: Miniflare, cookie: string) {
  const { call, account, device, start, exchange, poll, review } = clients(
    worker,
    cookie,
  );
  const { token, clientId } = await authorize(
    worker,
    cookie,
    "read offline_access",
  );
  const code = await start();
  await review(code.user_code);
  assert.equal(
    (await device("approve", { userCode: code.user_code })).status,
    200,
  );
  const cli = (await (
    await poll(code.device_code)
  ).json()) as StoredOAuthTokens;
  const mcpRead = () => call("read_note", token.access_token);
  assert.equal((await mcpRead()).status, 200);
  assert.equal((await account(cli.access_token)).status, 200);
  return async () => {
    assert.equal((await mcpRead()).status, 401);
    assert.equal((await account(cli.access_token)).status, 401);
    for (const [client_id, grant] of [
      [clientId, token],
      ["tstack-cli", cli],
    ] as const) {
      assert.ok(grant.refresh_token);
      const response = await exchange({
        client_id,
        grant_type: "refresh_token",
        refresh_token: grant.refresh_token,
        resource: grant === cli ? `${origin}/account` : serverUrl,
      });
      assert.equal(response.status, 400);
    }
  };
}

export async function checkDelegation(
  worker: Miniflare,
  db: Awaited<ReturnType<Miniflare["getD1Database"]>>,
  cookie: string,
  otherCookie: string,
  email: string,
  otherEmail: string,
  secret: string,
  logs: string[],
) {
  const { call, account, device, start, exchange, poll, review } = clients(
    worker,
    cookie,
  );
  const denied = await call("read_note");
  assert.equal(denied.status, 401);
  assert.match(
    denied.headers.get("www-authenticate")!,
    /oauth-protected-resource\/mcp/,
  );
  const read = (await authorize(worker, cookie, "read")).token.access_token;
  assert.equal((await account(read)).status, 401);
  assert.equal(
    (await device("code", { client_id: "tstack-cli", resource: serverUrl }))
      .status,
    400,
  );
  const waiting = await start();
  assert.equal(
    ((await (await poll(waiting.device_code)).json()) as { error: string })
      .error,
    "authorization_pending",
  );
  const refused = await start();
  await review(refused.user_code);
  assert.equal(
    (await device("deny", { userCode: refused.user_code })).status,
    200,
  );
  assert.equal(
    ((await (await poll(refused.device_code)).json()) as { error: string })
      .error,
    "access_denied",
  );
  const expired = await start();
  await db
    .prepare("UPDATE device_code SET expires_at=1 WHERE user_code=?")
    .bind(expired.user_code)
    .run();
  assert.equal(
    ((await (await poll(expired.device_code)).json()) as { error: string })
      .error,
    "expired_token",
  );
  const approved = await start();
  await review(approved.user_code);
  assert.equal(
    (await device("approve", { userCode: approved.user_code }, otherCookie))
      .status,
    403,
  );
  assert.equal(
    (await device("approve", { userCode: approved.user_code })).status,
    200,
  );
  const issued = await poll(approved.device_code);
  assert.equal(issued.status, 200);
  const cli = (await issued.json()) as StoredOAuthTokens;
  const claims = JSON.parse(
    Buffer.from(cli.access_token.split(".")[1]!, "base64url").toString(),
  );
  assert.equal(claims.aud, `${origin}/account`);
  assert.equal(claims.exp - claims.iat, 300);
  assert.equal((await call("read_note", cli.access_token)).status, 401);
  assert.equal(
    ((await (await account(cli.access_token)).json()) as { email: string })
      .email,
    email,
  );
  assert.equal((await poll(approved.device_code)).status, 400);
  assert.ok(cli.refresh_token);
  const renew = (refresh_token: string) =>
    exchange({ grant_type: "refresh_token", refresh_token });
  const renewed = await renew(cli.refresh_token);
  assert.equal(renewed.status, 200);
  const next = (await renewed.json()) as StoredOAuthTokens;
  assert.ok(next.refresh_token);
  const [race] = await Promise.all([
    renew(next.refresh_token),
    db.prepare("DELETE FROM oauth_consent WHERE client_id='tstack-cli'").run(),
  ]);
  if (race.ok) {
    const raced = (await race.json()) as StoredOAuthTokens;
    assert.equal((await account(raced.access_token)).status, 401);
    assert.equal((await renew(raced.refresh_token!)).status, 400);
  } else assert.equal(race.status, 400);
  assert.equal((await account(next.access_token)).status, 401);
  for (const value of [
    waiting.device_code,
    refused.device_code,
    expired.device_code,
    approved.device_code,
    cli.access_token,
    cli.refresh_token,
    next.refresh_token,
  ])
    assert.ok(!logs.some((line) => line.includes(value)));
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
