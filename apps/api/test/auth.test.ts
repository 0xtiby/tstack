import assert from "node:assert/strict";
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign,
} from "node:crypto";
import { globSync } from "node:fs";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { getAuthStateVerificationIdentifier } from "better-auth";
import { accountGetCurrent, configureSdk } from "@tstack/sdk";
import { Miniflare } from "miniflare";
import product from "../../../package.json" with { type: "json" };
import { auth } from "../scripts/auth.ts";
import { build } from "../scripts/build.ts";
import { migrateLocal } from "../scripts/migrate-local.ts";
import { compatibility } from "../src/worker-config.ts";
import { checkDelegation, deletionGrants } from "./oauth.ts";

type Session = {
  user: {
    id: string;
    emailVerified: boolean;
    name: string;
    image: string | null;
  };
};

test("Better Auth uses the product display name", async () => {
  assert.equal((await auth.$context).appName, product.displayName);
});

test("a provider subject has one binding even when two links reach insertion", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const path of globSync("migrations/*/migration.sql").sort())
    db.exec(await readFile(path, "utf8"));
  db.exec(
    `INSERT INTO user (id,name,email) VALUES ('u','Reader','reader@example.com')`,
  );
  const insert = db.prepare(
    `INSERT INTO account (id,provider_id,account_id,user_id,updated_at) VALUES (?,?,'subject','u',1)`,
  );
  insert.run("first", "google");
  insert.run("other", "apple");
  assert.throws(
    () => insert.run("second", "google"),
    /UNIQUE constraint failed/,
  );
});

test("upgrading the CLI client preserves existing grants and pending approvals", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const upgrade = "migrations/20261225120000_stable-cli/migration.sql";
  const migrations = globSync("migrations/*/migration.sql");
  for (const path of migrations.sort()) {
    if (path >= upgrade) break;
    db.exec(await readFile(path, "utf8"));
  }
  db.exec(`
    INSERT INTO user (id, name, email) VALUES ('u', 'Reader', 'reader@example.com');
    INSERT INTO oauth_resource (id, identifier, name) VALUES ('r', 'account', 'Account');
    INSERT INTO oauth_client_resource (id, client_id, resource_id) VALUES ('cr', 'tstack-cli', 'account');
    INSERT INTO oauth_consent (id, client_id, user_id, scopes) VALUES ('cli:u', 'tstack-cli', 'u', '["read"]');
    INSERT INTO oauth_refresh_token (id, token, client_id, user_id, scopes) VALUES ('rt', 'fixture', 'tstack-cli', 'u', '["read"]');
    INSERT INTO oauth_access_token (id, client_id, refresh_id, scopes) VALUES ('at', 'tstack-cli', 'rt', '["read"]');
    INSERT INTO device_code (id, device_code, user_code, user_id, expires_at, status, client_id, oauth_client_id)
    VALUES ('d', 'fixture', 'ABCD2345', 'u', 1, 'pending', 'tstack-cli', 'tstack-cli');
  `);
  db.exec(await readFile(upgrade, "utf8"));
  for (const table of [
    "oauth_client",
    "oauth_client_resource",
    "oauth_consent",
    "oauth_refresh_token",
    "oauth_access_token",
    "device_code",
  ]) {
    assert.deepEqual(
      db
        .prepare(`SELECT client_id FROM ${table}`)
        .all()
        .map((row) => row.client_id),
      ["cli"],
      table,
    );
  }
  db.exec("UPDATE device_code SET status = 'approved' WHERE id = 'd'");
  assert.equal(
    db.prepare("SELECT scopes FROM oauth_consent WHERE id = 'cli:u'").get()
      ?.scopes,
    '["read","offline_access"]',
  );
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("email sign-in on the bundled Worker", async (t) => {
  const dir = await mkdtemp(".alchemy-auth-");
  t.after(() => rm(dir, { recursive: true, force: true }));
  await build("test/fixtures/oauth-worker.ts", dir);
  const contents = await readFile(`${dir}/worker.js`, "utf8");
  assert.ok(
    !/react-dom|react\.transitional\.element|renderToStaticMarkup|@react-email/.test(
      contents,
    ),
  );
  const logs: string[] = [];
  const secret = randomBytes(32).toString("hex");
  const bundle = "com.example.ios";
  const servicesId = "com.example.web";
  const signingKey = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const key = {
    ...publicKey.export({ format: "jwk" }),
    kid: "fixture",
    alg: "RS256",
  };
  const appleKeys = `const originalFetch = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      const url = input.url ?? String(input);
      if (url === 'https://appleid.apple.com/auth/keys') return Response.json({ keys: [${JSON.stringify(key)}] });
      if (url === 'https://appleid.apple.com/auth/token') {
        const form = await new Request(input, init).formData();
        const [header, payload, signature] = form.get('client_secret').split('.');
        const decode = s => atob(s.replaceAll('-', '+').replaceAll('_', '/'));
        const claims = JSON.parse(decode(payload));
        const publicKey = await crypto.subtle.importKey('jwk', ${JSON.stringify(signingKey.publicKey.export({ format: "jwk" }))}, {name:'ECDSA', namedCurve:'P-256'}, false, ['verify']);
        if (claims.iss !== 'team' || claims.sub !== '${servicesId}' || claims.aud !== 'https://appleid.apple.com' ||
          form.get('client_id') !== claims.sub || JSON.parse(decode(header)).kid !== 'kid' ||
          !await crypto.subtle.verify({name:'ECDSA', hash:'SHA-256'}, publicKey, Uint8Array.from(decode(signature), c => c.charCodeAt(0)), new TextEncoder().encode(header + '.' + payload))) return new Response(null, {status: 400});
        return Response.json({id_token: form.get('code'), access_token:'fixture'});
      }
      return originalFetch(input, init);
    };\n`;
  const start = (
    from = "login@example.com",
    clock = "",
    googleSecret = "fixture",
  ) =>
    new Miniflare({
      handleStructuredLogs: (log) => logs.push(log.message),
      resourcePersistencePath: `${dir}/state`,
      resourceTmpPath: dir,
      workers: ["api", "replica"].map(
        (name) =>
          ({
            config: {
              name,
              compatibilityDate: compatibility.date,
              compatibilityFlags: compatibility.flags,
              env: {
                DB: { type: "d1", id: "auth" },
                EMAIL: {
                  type: "send-email",
                  allowedSenderAddresses: ["login@example.com"],
                },
                BETTER_AUTH_SECRET: {
                  type: "text",
                  value: secret,
                },
                BETTER_AUTH_URL: { type: "text", value: "http://localhost" },
                IOS_BUNDLE_IDENTIFIER: { type: "text", value: bundle },
                GOOGLE_CLIENT_ID: {
                  type: "text",
                  value: "web.apps.googleusercontent.com",
                },
                GOOGLE_CLIENT_SECRET: { type: "text", value: googleSecret },
                APPLE_SERVICES_ID: { type: "text", value: servicesId },
                APPLE_TEAM_ID: { type: "text", value: "team" },
                APPLE_KEY_ID: { type: "text", value: "kid" },
                APPLE_PRIVATE_KEY: {
                  type: "text",
                  value: signingKey.privateKey
                    .export({ format: "pem", type: "pkcs8" })
                    .toString(),
                },
                EMAIL_FROM: { type: "text", value: from },
              },
              manifest: {
                mainModule: "worker.js",
                modules: {
                  "worker.js": {
                    type: "esm",
                    contents: clock + appleKeys + contents,
                  },
                },
              },
            },
          }) as const,
      ),
    });
  let worker = start();
  t.after(() => worker.dispose());
  const email = "reader@example.com";
  const publicResponses: string[] = [];
  // Use separate IPs for code lifecycle tests so the route limit cannot mask a locked code.
  let client = 0;
  const post = async (
    path: string,
    body: object,
    ip = `203.0.113.${++client}`,
    index = client,
    cookie?: string,
  ) => {
    const response = await worker.dispatchFetch(
      `http://localhost/api/auth/${path}`,
      {
        method: "POST",
        headers: {
          ...(cookie && { cookie }),
          "MF-Route-Override": index % 2 ? "replica" : "api",
          origin: "http://localhost",
          "content-type": "application/json",
          "cf-connecting-ip": ip,
          "user-agent": `Device/${index}`,
          "x-forwarded-for": `198.51.100.${index}`,
          "x-real-ip": `198.51.100.${index}`,
          forwarded: `for=198.51.100.${index}`,
        },
        body: JSON.stringify(body),
      },
    );
    if (!response.ok || path === "email-otp/send-verification-otp") {
      assert.ok(!response.headers.has("set-cookie"));
      publicResponses.push(
        await response.clone().text(),
        JSON.stringify([...response.headers]),
      );
    }
    return response;
  };
  const redeem = (code: string, verifier: string, route = "api") =>
    worker.dispatchFetch("http://localhost/api/auth/mobile/exchange", {
      method: "POST",
      headers: {
        "MF-Route-Override": route,
        "user-agent": "MobileApp/1",
        "expo-origin": `${product.scheme}://`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ code, verifier }),
    });
  const send = (to = email) =>
    post("email-otp/send-verification-otp", { email: to, type: "sign-in" });
  const verify = (otp: string) => post("sign-in/email-otp", { email, otp });
  const seen = new Set<string>();
  async function requestCode(
    to = email,
    delivery = send(to),
    instruction?: string,
  ) {
    const response = await delivery;
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true });
    return readCode(instruction);
  }
  async function readCode(
    instruction = `sign in to ${product.displayName}`,
    pattern = /^(\d{6})$/m,
  ) {
    for (let i = 0; i < 100; i++) {
      const files = (await readdir(dir, { recursive: true })).filter(
        (f) => !seen.has(f),
      );
      const html = files.find((f) => f.endsWith(".html"));
      const text = files.find((f) => f.endsWith(".txt"));
      if (html && text) {
        const plain = await readFile(`${dir}/${text}`, "utf8");
        const markup = await readFile(`${dir}/${html}`, "utf8");
        const match = plain.match(pattern);
        if (match?.[1] && markup.includes(match[0])) {
          assert.ok(plain.includes(instruction));
          const escaped = instruction
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#x27;");
          assert.ok(markup.includes(escaped));
          seen.add(html);
          seen.add(text);
          return match[1];
        }
      }
      await delay(20);
    }
    assert.fail("Expected matching text and HTML deliveries");
  }
  const unavailable = await send();
  assert.equal(unavailable.status, 500);
  assert.equal(await unavailable.text(), "");
  const db = await migrateLocal(worker);
  await t.test(
    "timed-out provider returns cannot create a session or choose a redirect",
    async () => {
      for (const mobile of [false, true]) {
        const callbackURL = mobile
          ? `${product.scheme}:///sessions?attempt=${randomUUID()}`
          : "http://localhost/consent?scope=read";
        const provider = mobile ? "apple" : "google";
        const start = await worker.dispatchFetch(
          "http://localhost/api/auth/sign-in/social",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "cf-connecting-ip": "192.0.2.49",
              ...(mobile
                ? {
                    "expo-origin": `${product.scheme}://`,
                    "x-mobile-verifier": randomUUID(),
                  }
                : { origin: "http://localhost" }),
            },
            body: JSON.stringify({
              provider,
              callbackURL,
              errorCallbackURL: callbackURL,
              ...(mobile && { disableRedirect: true }),
            }),
          },
        );
        assert.equal(start.status, 200);
        const { url } = (await start.json()) as { url: string };
        const state = new URL(url).searchParams.get("state")!;
        const proxy = `http://localhost/api/auth/expo-authorization-proxy?${new URLSearchParams({ authorizationURL: url })}`;
        if (mobile)
          assert.equal(
            (
              await worker.dispatchFetch(proxy, { redirect: "manual" })
            ).headers.get("location"),
            url,
          );
        await db
          .prepare(
            mobile
              ? "DELETE FROM verification WHERE identifier = ?"
              : "UPDATE verification SET expires_at = 1 WHERE identifier = ?",
          )
          .bind(getAuthStateVerificationIdentifier(state))
          .run();
        const params = new URLSearchParams({
          state,
          code: "private",
          redirect_uri: "https://other.example/",
        });
        const callback = `http://localhost/api/auth/callback/${provider}`;
        const result = mobile
          ? await worker.dispatchFetch(callback, {
              method: "POST",
              headers: {
                origin: "https://appleid.apple.com",
                "content-type": "application/x-www-form-urlencoded",
              },
              body: params.toString(),
              redirect: "manual",
            })
          : await worker.dispatchFetch(`${callback}?${params}`, {
              redirect: "manual",
            });
        assert.equal(result.status, 302, provider);
        assert.equal(
          result.headers.get("location"),
          mobile
            ? `${callbackURL}&error=sign_in_failed`
            : "http://localhost/account?error=sign_in_failed",
        );
        assert.ok(!result.headers.has("set-cookie"));
        const replay = await worker.dispatchFetch(`${callback}?${params}`, {
          redirect: "manual",
        });
        assert.equal(
          replay.headers.get("location"),
          "http://localhost/account?error=sign_in_failed",
        );
        assert.equal(await db.prepare("SELECT id FROM session").first(), null);
        assert.equal(
          (await worker.dispatchFetch(proxy, { redirect: "manual" })).status,
          403,
        );
      }
    },
  );
  await t.test(
    "Web Google cannot use the Expo proxy and cancellation issues no session",
    async () => {
      const callbackURL = "http://localhost/consent?scope=read&scope=write";
      const body = {
        provider: "google",
        callbackURL,
        errorCallbackURL: callbackURL,
      };
      const response = await post("sign-in/social", body);
      assert.equal(response.status, 200);
      const url = new URL(((await response.json()) as { url: string }).url);
      assert.equal(url.origin, "https://accounts.google.com");
      assert.equal(
        (
          await worker.dispatchFetch(
            `http://localhost/api/auth/expo-authorization-proxy?${new URLSearchParams({ authorizationURL: url.href })}`,
            { redirect: "manual" },
          )
        ).status,
        403,
      );
      assert.equal(
        url.searchParams.get("client_id"),
        "web.apps.googleusercontent.com",
      );
      assert.equal(
        url.searchParams.get("redirect_uri"),
        "http://localhost/api/auth/callback/google",
      );
      const state = url.searchParams.get("state");
      const cookie = response.headers.get("set-cookie")!.split(";")[0]!;
      const cancel = await worker.dispatchFetch(
        `http://localhost/api/auth/callback/google?state=${state}&error=access_denied&error_description=private`,
        { headers: { cookie }, redirect: "manual" },
      );
      assert.equal(
        cancel.headers.get("location"),
        `${callbackURL}&error=sign_in_failed`,
      );
      assert.doesNotMatch(
        cancel.headers.get("set-cookie") ?? "",
        /session_token/,
      );
      for (const field of [
        "callbackURL",
        "errorCallbackURL",
        "newUserCallbackURL",
      ]) {
        const denied = await post("sign-in/social", {
          ...body,
          [field]: `${product.scheme}://account`,
        });
        assert.ok([400, 403].includes(denied.status));
      }
    },
  );
  const metadata = await worker.dispatchFetch(
    "http://localhost/.well-known/oauth-protected-resource/mcp",
  );
  assert.equal(metadata.status, 200);
  assert.equal(
    ((await metadata.json()) as { resource: string }).resource,
    "http://localhost/mcp",
  );
  const otp = await requestCode();
  assert.equal(await db.prepare("SELECT id FROM user").first(), null);
  const row = await db
    .prepare("SELECT value, expires_at, created_at FROM verification")
    .first<{ value: string; expires_at: number; created_at: number }>();
  assert.ok(
    row &&
      row.value === `${createHash("sha256").update(otp).digest("base64url")}:0`,
  );
  assert.ok(Math.abs(row.expires_at - row.created_at - 300000) < 1000);
  assert.equal(
    (await post("email-otp/verify-email", { email, otp })).status,
    400,
  );
  const attempts = await Promise.all([verify(otp), verify(otp)]);
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 400]);
  const login = attempts.find((r) => r.ok)!;
  const { user } = (await login.json()) as Session;
  assert.ok(user.id && user.emailVerified && user.name === "");
  const cookie = login.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);
  const session = await worker.dispatchFetch(
    "http://localhost/api/auth/get-session",
    { headers: { cookie } },
  );
  const initial = (await session.json()) as Session & {
    session: { createdAt: string; expiresAt: string };
  };
  assert.equal(initial.user.id, user.id);
  configureSdk((await worker.ready).href);
  await t.test(
    "permanent deletion requires a matching session and a single-use email link",
    async () => {
      const email = "remove@example.com";
      const login = async () => {
        const result = await post("sign-in/email-otp", {
          email,
          otp: await requestCode(email),
        });
        const session = result.headers.get("set-cookie")?.split(";")[0];
        assert.ok(session);
        return { session, user: ((await result.json()) as Session).user };
      };
      const owner = await login();
      const second = await login();
      assert.equal(
        (
          await post(
            "update-user",
            { name: "Old profile" },
            undefined,
            undefined,
            owner.session,
          )
        ).status,
        200,
      );
      const remove = (session?: string, token?: string) =>
        post("delete-user", { token }, undefined, undefined, session);
      const requestLink = async () => {
        const response = await remove(owner.session);
        assert.equal(response.status, 200);
        assert.equal(
          ((await response.json()) as { message: string }).message,
          "Verification email sent",
        );
        return readCode(
          "24 hours",
          /http:\/\/localhost\/delete-account#([a-z0-9]{32})/,
        );
      };
      const first = await requestLink();
      assert.equal((await remove(undefined, first)).status, 401);
      assert.equal((await remove(cookie, first)).status, 404);
      const expired = await requestLink();
      const row = await db
        .prepare(
          "SELECT expires_at - created_at AS lifetime FROM verification WHERE identifier = ?",
        )
        .bind(`delete-account-${expired}`)
        .first<{ lifetime: number }>();
      assert.ok(row && Math.abs(row.lifetime - 86400000) < 1000);
      await db
        .prepare("UPDATE verification SET expires_at = 0 WHERE identifier = ?")
        .bind(`delete-account-${expired}`)
        .run();
      assert.equal((await remove(owner.session, expired)).status, 404);
      const token = await requestLink();
      const checkRevoked = await deletionGrants(worker, owner.session);
      const reset = await requestCode(
        email,
        post("email-otp/request-password-reset", { email }),
        `reset your ${product.displayName} password`,
      );
      const oldCode = await requestCode(email);
      const verification = await requestCode(
        email,
        post(
          "email-otp/send-verification-otp",
          { email, type: "email-verification" },
          undefined,
          undefined,
          owner.session,
        ),
        "verify your email address",
      );
      const deleted = await remove(second.session, token);
      assert.equal(deleted.status, 200);
      assert.match(
        deleted.headers.get("set-cookie") ?? "",
        /session_token=;.*Max-Age=0/i,
      );
      for (const table of [
        "account",
        "session",
        "device_code",
        "oauth_consent",
        "oauth_refresh_token",
        "oauth_access_token",
      ])
        assert.equal(
          await db
            .prepare(`SELECT id FROM ${table} WHERE user_id = ?`)
            .bind(owner.user.id)
            .first(),
          null,
        );
      for (const { session } of [owner, second])
        await assert.rejects(
          accountGetCurrent({ headers: { cookie: session } }),
          { status: 401 },
        );
      assert.equal(
        (await post("sign-in/email-otp", { email, otp: oldCode })).status,
        400,
      );
      const fresh = await login();
      assert.notEqual(fresh.user.id, owner.user.id);
      assert.equal(fresh.user.name, "");
      assert.equal(
        (await post("email-otp/verify-email", { email, otp: verification }))
          .status,
        400,
      );
      await checkRevoked();
      assert.equal(
        (
          await post("email-otp/reset-password", {
            email,
            otp: reset,
            password: "NEWPASS1!",
          })
        ).status,
        400,
      );
      assert.equal((await remove(fresh.session, token)).status, 404);
      assert.equal(
        (await accountGetCurrent({ headers: { cookie: fresh.session } })).data
          .id,
        fresh.user.id,
      );
      await post("sign-out", {}, undefined, undefined, fresh.session);
      assert.equal(
        (await accountGetCurrent({ headers: { cookie } })).data.id,
        user.id,
      );
    },
  );
  await t.test(
    "the SDK isolates concurrent accounts and sign-out revokes only its session",
    async (accounts) => {
      const account = (token?: string) =>
        accountGetCurrent({
          headers: token ? { cookie: token } : {},
        });
      await assert.rejects(account(), { status: 401 });
      const otherEmail = "other@example.com";
      const other = await post("sign-in/email-otp", {
        email: otherEmail,
        otp: await requestCode(otherEmail),
      });
      const otherCookie = other.headers.get("set-cookie")?.split(";")[0];
      assert.ok(otherCookie);
      const otherId = ((await other.json()) as Session).user.id;
      await accounts.test(
        "MCP and CLI delegation, business permissions and rotation",
        async () => {
          await checkDelegation(
            worker,
            db,
            cookie,
            otherCookie,
            email,
            otherEmail,
            secret,
            logs,
          );
        },
      );
      const [first, second] = await Promise.all([
        account(cookie),
        account(otherCookie),
      ]);
      assert.deepEqual(first.data, { id: user.id, email });
      assert.deepEqual(second.data, {
        id: otherId,
        email: otherEmail,
      });
      assert.equal(first.headers.get("cache-control"), "no-store");
      await accounts.test(
        "only the owner can end other device sessions",
        async () => {
          const list = async (cookie: string) => {
            const response = await worker.dispatchFetch(
              "http://localhost/api/auth/list-sessions",
              { headers: { cookie } },
            );
            assert.equal(response.status, 200);
            assert.equal(response.headers.get("cache-control"), "no-store");
            return (await response.json()) as {
              token: string;
              userAgent: string;
              ipAddress: string;
              createdAt: string;
            }[];
          };
          const revoke = (token?: string) =>
            worker.dispatchFetch(
              `http://localhost/api/auth/${token ? "revoke-session" : "revoke-other-sessions"}`,
              {
                method: "POST",
                headers: {
                  cookie,
                  origin: "http://localhost",
                  "content-type": "application/json",
                },
                body: JSON.stringify({ token }),
              },
            );
          const [foreign] = await list(otherCookie);
          assert.equal((await revoke(foreign.token)).status, 403);
          assert.equal((await account(otherCookie)).status, 200);
          const loginDevice = async (index: number) => {
            const response = await post(
              "sign-in/email-otp",
              { email, otp: await requestCode() },
              `203.0.113.${index}`,
              index,
            );
            const device = response.headers.get("set-cookie")?.split(";")[0];
            assert.ok(device);
            return device;
          };
          const tablet = await loginDevice(101);
          const phone = await loginDevice(102);
          const sessions = await list(cookie);
          assert.equal(sessions.length, 3);
          const target = sessions.find((s) => s.userAgent === "Device/101");
          assert.ok(target && Date.parse(target.createdAt));
          assert.equal(target.ipAddress, "203.0.113.101");
          assert.equal((await revoke(target.token)).status, 200);
          await assert.rejects(account(tablet), { status: 401 });
          assert.equal((await account(phone)).status, 200);
          assert.equal((await revoke()).status, 200);
          await assert.rejects(account(phone), { status: 401 });
          assert.equal((await account(cookie)).status, 200);
          assert.equal((await list(cookie)).length, 1);
        },
      );
      const signOut = (origin: string) =>
        worker.dispatchFetch("http://localhost/api/auth/sign-out", {
          method: "POST",
          headers: {
            cookie: otherCookie,
            "expo-origin": origin,
            "content-type": "application/json",
          },
          body: "{}",
        });
      assert.equal((await signOut("other-app://")).status, 403);
      assert.equal((await account(otherCookie)).status, 200);
      assert.equal((await signOut("tstack-mobile://")).status, 200);
      await assert.rejects(account(otherCookie), { status: 401 });
      assert.equal((await account(cookie)).status, 200);
    },
  );
  assert.equal((await verify(otp)).status, 400);
  const previous = await requestCode();
  const latest = await requestCode();
  const stale = await verify(previous);
  assert.equal(stale.status, 400);
  const other = await post("sign-in/email-otp", {
    email: "unknown@example.com",
    otp: latest,
  });
  assert.equal(other.status, 400);
  assert.deepEqual(await stale.json(), await other.json());
  const next = await verify(latest);
  assert.equal(((await next.json()) as Session).user.id, user.id);
  await t.test(
    "only the signed-in profile changes across devices",
    async () => {
      const device = next.headers.get("set-cookie")?.split(";")[0];
      assert.ok(device && device !== cookie);
      const update = (body: object, token = cookie) =>
        worker.dispatchFetch("http://localhost/api/auth/update-user", {
          method: "POST",
          headers: {
            cookie: token,
            origin: "http://localhost",
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });
      const read = async (token: string) => {
        const response = await worker.dispatchFetch(
          "http://localhost/api/auth/get-session",
          {
            headers: { cookie: token },
          },
        );
        assert.equal(response.headers.get("cache-control"), "no-store");
        return ((await response.json()) as Session).user.name;
      };
      assert.equal((await update({ name: "Ada Lovelace" })).status, 200);
      assert.equal(await read(device), "Ada Lovelace");
      assert.equal((await update({ name: "Anonymous" }, "")).status, 401);
      const strangerEmail = "stranger@example.com";
      const stranger = await post("sign-in/email-otp", {
        email: strangerEmail,
        otp: await requestCode(strangerEmail),
      });
      const token = stranger.headers.get("set-cookie")?.split(";")[0];
      assert.ok(token);
      assert.equal(await read(token), "");
      assert.equal(
        (await update({ id: user.id, name: "Wrong" }, token)).status,
        400,
      );
      const logout = await worker.dispatchFetch(
        "http://localhost/api/auth/sign-out",
        {
          method: "POST",
          headers: {
            cookie: token,
            origin: "http://localhost",
            "content-type": "application/json",
          },
          body: "{}",
        },
      );
      assert.equal(logout.status, 200);
      assert.equal((await update({ image: "photo" })).status, 400);
      assert.equal(await read(cookie), "Ada Lovelace");
      assert.equal((await update({ name: "" }, device)).status, 200);
      assert.equal(await read(cookie), "");
    },
  );
  const locked = await requestCode();
  for (let i = 0; i < 3; i++)
    assert.equal(
      (await verify(locked === "000000" ? "111111" : "000000")).status,
      400,
    );
  assert.equal((await verify(locked)).status, 403);
  const expired = await requestCode();
  await db.prepare("UPDATE verification SET expires_at = 0").run();
  assert.equal((await verify(expired)).status, 400);
  assert.equal(
    (
      await post("email-otp/send-verification-otp", {
        email,
        type: "email-verification",
      })
    ).status,
    400,
  );

  await t.test(
    "password registration verifies once before opening a session",
    async (t) => {
      const credentials = {
        name: "",
        email: "new@example.com",
        password: "ABCDEF1!",
      };
      t.after(async () => {
        await db
          .prepare("DELETE FROM user WHERE email = ?")
          .bind(credentials.email)
          .run();
      });
      const signup = await post("sign-up/email", credentials);
      assert.equal(signup.status, 200);
      assert.ok(!signup.headers.has("set-cookie"));
      assert.equal(
        await db
          .prepare(
            "SELECT session.id FROM session JOIN user ON user.id = session.user_id WHERE user.email = ?",
          )
          .bind(credentials.email)
          .first(),
        null,
      );
      const duplicate = await post("sign-up/email", {
        ...credentials,
        password: "DIFFERENT2!",
      });
      assert.equal(duplicate.status, signup.status);
      assert.ok(!duplicate.headers.has("set-cookie"));
      for (const response of [signup, duplicate]) {
        const data = (await response.json()) as Session & {
          token: string | null;
        };
        assert.equal(data.token, null);
        assert.equal(data.user.emailVerified, false);
      }
      const otp = await readCode("verify your email");
      const verified = await post("email-otp/verify-email", {
        email: credentials.email,
        otp,
      });
      assert.equal(verified.status, 200);
      const cookie = verified.headers.get("set-cookie")?.split(";")[0];
      assert.ok(cookie);
      assert.equal(
        (await accountGetCurrent({ headers: { cookie } })).data.email,
        credentials.email,
      );
      assert.ok(((await verified.json()) as Session).user.emailVerified);
      assert.ok(
        (await post("sign-in/email", credentials)).headers.has("set-cookie"),
      );
      assert.equal(
        (await readdir(dir, { recursive: true })).filter(
          (f) => f.endsWith(".html") && !seen.has(f),
        ).length,
        0,
      );
    },
  );
  await t.test("password policy rejects each missing requirement", async () => {
    for (const password of [
      "ABCDE1!",
      "A1!".padEnd(129, "X"),
      "abcdef1!",
      "ABCDEFG!",
      "ABCDEFG1",
      "ABCDEF1 ",
    ]) {
      assert.equal(
        (
          await post("sign-up/email", {
            name: "",
            email: "policy@example.com",
            password,
          })
        ).status,
        400,
      );
    }
  });
  await t.test(
    "only the correct password resumes verification and rotates the code",
    async (t) => {
      const email = "resume@example.com";
      t.after(async () => {
        await db.prepare("DELETE FROM user WHERE email = ?").bind(email).run();
      });
      const password = "A1!".padEnd(128, "X");
      assert.equal(
        (await post("sign-up/email", { name: "", email, password })).status,
        200,
      );
      const first = await readCode("verify your email");
      const wrong = await post("sign-in/email", { email, password: "wrong" });
      const unknown = await post("sign-in/email", {
        email: "absent@example.com",
        password,
      });
      assert.equal(wrong.status, 401);
      assert.equal(unknown.status, 401);
      assert.deepEqual(await wrong.json(), await unknown.json());
      const resume = await post("sign-in/email", { email, password });
      assert.equal(resume.status, 403);
      assert.equal(
        ((await resume.json()) as { code: string }).code,
        "EMAIL_NOT_VERIFIED",
      );
      const otp = await readCode("verify your email");
      assert.equal(
        (await post("email-otp/verify-email", { email, otp: first })).status,
        400,
      );
      assert.equal(
        (await post("email-otp/verify-email", { email, otp })).status,
        200,
      );
      assert.equal(
        (await post("sign-in/email", { email, password })).status,
        200,
      );
    },
  );
  await t.test(
    "sign-in OTP removes the unproven password and all previous sessions",
    async (t) => {
      const email = "recover@example.com";
      t.after(async () => {
        await db.prepare("DELETE FROM user WHERE email = ?").bind(email).run();
      });
      const password = "ABCD 12!";
      const signup = await post("sign-up/email", { name: "", email, password });
      const { user } = (await signup.json()) as Session;
      await readCode("verify your email");
      await db
        .prepare(
          "INSERT INTO session (id,token,user_id,expires_at,updated_at) VALUES ('old','old',?,?,?)",
        )
        .bind(user.id, Date.now() + 60000, Date.now())
        .run();
      const recovery = await post("sign-in/email-otp", {
        email,
        otp: await requestCode(email),
      });
      assert.ok(recovery.headers.has("set-cookie"));
      assert.equal(
        await db.prepare("SELECT id FROM session WHERE id = 'old'").first(),
        null,
      );
      assert.equal(
        await db
          .prepare("SELECT id FROM account WHERE user_id = ?")
          .bind(user.id)
          .first(),
        null,
      );
      assert.equal(
        (await post("sign-in/email", { email, password })).status,
        401,
      );
    },
  );
  await t.test(
    "password resets end all sessions and changes renew only the caller",
    async () => {
      const email = "reset@example.com";
      const login = async (password?: string) => {
        const response = password
          ? await post("sign-in/email", { email, password })
          : await post("sign-in/email-otp", {
              email,
              otp: await requestCode(email),
            });
        const cookie = response.headers.get("set-cookie")?.split(";")[0];
        assert.ok(cookie);
        return { cookie, id: ((await response.json()) as Session).user.id };
      };
      const account = (cookie: string) =>
        accountGetCurrent({ headers: { cookie } });
      const owner = await login();
      let device = owner;
      const request = (email: string) =>
        post("email-otp/request-password-reset", { email });
      const missing = "missing@example.com";
      const unknown = await request(missing);
      assert.equal(unknown.status, 200);
      assert.deepEqual(await unknown.json(), {
        success: true,
      });
      assert.equal(
        (
          await post("email-otp/reset-password", {
            email: missing,
            otp: "012345",
            password: "ABCDEF1!",
          })
        ).status,
        400,
      );
      assert.equal(
        await db
          .prepare("SELECT id FROM user WHERE email = ?")
          .bind(missing)
          .first(),
        null,
      );
      const invalid = [
        "ABCDE1!",
        "A1!".padEnd(129, "X"),
        "abcdef1!",
        "ABCDEFG!",
        "ABCDEF1 ",
      ];
      for (const password of ["ABCDEF1!", "X1!".padEnd(128, "X")]) {
        const other = await login();
        const otp = await requestCode(
          email,
          request(email),
          `reset your ${product.displayName} password`,
        );
        const reset = (password: string) =>
          post("email-otp/reset-password", { email, otp, password });
        for (const weak of invalid)
          assert.equal((await reset(weak)).status, 400);
        assert.equal((await reset(password)).status, 200);
        assert.equal((await reset("REUSED1!")).status, 400);
        await assert.rejects(account(device.cookie), { status: 401 });
        await assert.rejects(account(other.cookie), { status: 401 });
        device = await login(password);
        assert.equal(device.id, owner.id);
      }
      let current = "X1!".padEnd(128, "X");
      for (const [next, revokeOtherSessions] of [
        ["CHANGE1!", undefined],
        ["A2!".padEnd(128, "X"), false],
      ] as const) {
        const other = await login(current);
        const change = (newPassword: string, currentPassword = current) =>
          post(
            "change-password",
            { currentPassword, newPassword, revokeOtherSessions },
            undefined,
            undefined,
            device.cookie,
          );
        for (const weak of invalid)
          assert.equal((await change(weak)).status, 400);
        assert.equal((await change(next, "incorrect")).status, 400);
        assert.equal((await account(other.cookie)).data.id, owner.id);
        const result = await change(next);
        assert.equal(result.status, 200);
        const cookie = result.headers.get("set-cookie")?.split(";")[0];
        assert.ok(cookie);
        await assert.rejects(account(device.cookie), { status: 401 });
        await assert.rejects(account(other.cookie), { status: 401 });
        assert.equal((await account(cookie)).data.id, owner.id);
        device = { cookie, id: owner.id };
        current = next;
      }
      assert.equal(
        (await post("sign-out", {}, undefined, undefined, device.cookie))
          .status,
        200,
      );
    },
  );
  await t.test(
    "changing a passwordless account requires both inboxes",
    async () => {
      const original = "before@example.com";
      const newEmail = "after@example.com";
      async function loginAs(address: string) {
        const result = await post("sign-in/email-otp", {
          email: address,
          otp: await requestCode(address),
        });
        const token = result.headers.get("set-cookie")?.split(";")[0];
        assert.ok(token);
        return { token, id: ((await result.json()) as Session).user.id };
      }
      const owner = await loginAs(original);
      const account = async () =>
        (await accountGetCurrent({ headers: { cookie: owner.token } })).data;
      const change = (path: string, body: object, token = owner.token) =>
        worker.dispatchFetch(`http://localhost/api/auth/${path}`, {
          method: "POST",
          headers: {
            cookie: token,
            origin: "http://localhost",
            "cf-connecting-ip": `203.0.113.${++client}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });
      const currentCode = () =>
        requestCode(
          original,
          change("email-otp/send-verification-otp", {
            email: original,
            type: "email-verification",
          }),
          "verify your email",
        );
      const request = (otp?: string, target = newEmail) =>
        change("email-otp/request-email-change", { newEmail: target, otp });
      const confirm = (otp: string) =>
        change("email-otp/change-email", { newEmail, otp });
      assert.equal((await change("change-email", { newEmail })).status, 404);
      assert.equal(
        (
          await change("email-otp/send-verification-otp", {
            type: "change-email",
            email: newEmail,
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await change(
            "email-otp/request-email-change",
            { newEmail, otp: "123456" },
            "",
          )
        ).status,
        401,
      );
      const expire = () =>
        db
          .prepare(
            "UPDATE verification SET expires_at = 0 WHERE identifier IN (?, ?)",
          )
          .bind(
            `email-verification-otp-${original}`,
            `change-email-otp-${owner.id}:${newEmail}`,
          )
          .run();
      const expiredCurrent = await currentCode();
      await expire();
      assert.equal((await request(expiredCurrent)).status, 400);
      const taken = await request(await currentCode(), email);
      assert.equal(taken.status, 200);
      assert.deepEqual(await taken.json(), { success: true });
      assert.deepEqual(await account(), { id: owner.id, email: original });
      const expiredNew = await requestCode(
        newEmail,
        request(await currentCode()),
        "confirm your new email address",
      );
      await expire();
      assert.equal((await confirm(expiredNew)).status, 400);
      const abandoned = await requestCode(
        newEmail,
        request(await currentCode()),
        "confirm your new email address",
      );
      const replaced = await currentCode();
      assert.equal((await confirm(abandoned)).status, 400);
      const first = await currentCode();
      assert.equal((await request(replaced)).status, 400);
      assert.equal((await request()).status, 400);
      assert.equal((await confirm(first)).status, 400);
      const second = await requestCode(
        newEmail,
        request(first),
        "confirm your new email address",
      );
      assert.notEqual(first, second);
      assert.equal((await request(first)).status, 400);
      assert.equal(
        (
          await change(
            "email-otp/change-email",
            { newEmail, otp: second },
            cookie,
          )
        ).status,
        400,
      );
      assert.equal((await confirm(first)).status, 400);
      assert.deepEqual(await account(), { id: owner.id, email: original });
      assert.equal((await confirm(second)).status, 200);
      assert.deepEqual(await account(), { id: owner.id, email: newEmail });
      const fresh = await loginAs(newEmail);
      const former = await loginAs(original);
      assert.equal(fresh.id, owner.id);
      assert.notEqual(former.id, owner.id);
      for (const { token } of [owner, fresh, former])
        assert.equal((await change("sign-out", {}, token)).status, 200);
    },
  );
  const reloadProfile = async (cookie: string) => {
    const response = await worker.dispatchFetch(
      "http://localhost/api/auth/get-session",
      { headers: { cookie } },
    );
    return ((await response.json()) as Session).user;
  };
  await t.test(
    "Apple resumes the linked relay account without a second name or email",
    async () => {
      const relay = "alias@privaterelay.appleid.com";
      const proof = (claims: object) => {
        const encode = (value: object) =>
          Buffer.from(JSON.stringify(value)).toString("base64url");
        const iat = Math.floor(Date.now() / 1000);
        const nonce = randomUUID();
        const data = `${encode({ alg: key.alg, kid: key.kid })}.${encode({
          iss: "https://appleid.apple.com",
          aud: bundle,
          sub: "relay-user",
          nonce,
          iat,
          exp: iat + 300,
          ...claims,
        })}`;
        return {
          nonce,
          token: `${data}.${sign("sha256", Buffer.from(data), privateKey).toString("base64url")}`,
        };
      };
      const apple = (idToken: object) =>
        post("sign-in/social", { provider: "apple", idToken });
      const personal = "apple@example.com";
      const claims = {
        sub: "personal-user",
        email: personal,
        email_verified: true,
      };
      await db
        .prepare(
          "INSERT INTO user (id, name, email) VALUES ('personal', 'Pat', ?)",
        )
        .bind(personal)
        .run();
      const state = () =>
        db
          .prepare(
            "SELECT (SELECT count(*) FROM session) AS sessions, (SELECT count(*) FROM account WHERE provider_id = 'apple') AS links",
          )
          .first();
      const unverified = await state();
      assert.equal((await apple(proof(claims))).status, 401);
      assert.deepEqual(await state(), unverified);
      const login = await post("sign-in/email-otp", {
        email: personal,
        otp: await requestCode(personal),
      });
      assert.equal(((await login.json()) as Session).user.id, "personal");
      const valid = proof(claims);
      const before = await state();
      for (const invalid of [
        proof({ ...claims, email_verified: "false" }),
        proof({ ...claims, aud: "com.other.ios" }),
        proof({ ...claims, exp: 1 }),
        proof({ ...claims, iss: "https://other.example" }),
        { ...valid, token: valid.token + "bad" },
        { ...valid, nonce: randomUUID() },
        { ...proof({}), user: { email: personal } },
        { token: valid.token },
      ])
        assert.equal((await apple(invalid)).status, 401);
      assert.deepEqual(await state(), before);
      const linked = await apple(valid);
      const matched = ((await linked.json()) as Session).user;
      assert.equal(matched.id, "personal");
      assert.equal(matched.name, "Pat");
      const after = await state();
      assert.equal(after?.links, Number(before?.links) + 1);
      assert.equal((await apple(valid)).status, 401);
      assert.deepEqual(await state(), after);
      const personalCookie = login.headers.get("set-cookie")!.split(";")[0]!;
      const link = (idToken: object) =>
        post(
          "link-social",
          { provider: "apple", idToken },
          undefined,
          undefined,
          personalCookie,
        );
      for (const invalid of [
        proof({ email: relay, email_verified: true }),
        proof({ email: personal, email_verified: false }),
        { token: proof(claims).token },
      ])
        assert.equal((await link(invalid)).status, 401);
      assert.deepEqual(await state(), after);
      const methods = async () => {
        const response = await worker.dispatchFetch(
          "http://localhost/api/auth/list-accounts",
          {
            headers: { cookie: personalCookie },
          },
        );
        assert.equal(response.status, 200);
        return (await response.json()) as { id: string; providerId: string }[];
      };
      const [only] = await methods();
      const unlink = (accountId: string) =>
        post(
          "unlink-account",
          { accountId },
          undefined,
          undefined,
          personalCookie,
        );
      assert.equal((await unlink(only!.id)).status, 400);
      const second = { ...claims, sub: "second-user" };
      assert.equal((await link(proof(second))).status, 200);
      assert.equal(
        ((await (await apple(proof(second))).json()) as Session).user.id,
        "personal",
      );
      const accounts = await methods();
      assert.equal(accounts.length, 2);
      const removed = await Promise.all(accounts.map(({ id }) => unlink(id)));
      assert.deepEqual(removed.map((r) => r.status).sort(), [200, 400]);
      assert.equal((await methods()).length, 1);
      const first = await apple({
        ...proof({
          email: relay,
          email_verified: "true",
          is_private_email: true,
        }),
        user: { email: personal, name: { firstName: "Alex" } },
      });
      assert.equal(first.status, 200);
      const { user } = (await first.json()) as Session;
      assert.notEqual(user.id, "personal");
      assert.equal(user.name, "Alex");
      const session = first.headers.get("set-cookie")!.split(";")[0]!;
      assert.equal((await reloadProfile(session)).image, null);
      const conflict = await link(
        proof({ email: personal, email_verified: true }),
      );
      assert.equal(conflict.status, 401);
      assert.ok(!(await conflict.text()).includes(user.id));
      assert.equal((await methods()).length, 1);
      await post(
        "update-user",
        { name: "Chosen" },
        undefined,
        undefined,
        session,
      );
      assert.equal(
        (await post("sign-out", {}, undefined, undefined, session)).status,
        200,
      );
      const again = await apple(proof({}));
      assert.equal(again.status, 200);
      const returning = ((await again.json()) as Session).user;
      assert.equal(returning.id, user.id);
      assert.equal(returning.name, "Chosen");
      const callbackURL = "http://localhost/sessions";
      const begin = (target = callbackURL) =>
        post("sign-in/social", {
          provider: "apple",
          callbackURL: target,
          errorCallbackURL: target,
        });
      assert.equal((await begin("https://other.example/account")).status, 403);
      const mobilePath = `${product.scheme}:///sessions`;
      const verifier = crypto.randomUUID();
      const mobileURL = `${mobilePath}?attempt=${crypto.randomUUID()}`;
      assert.equal((await begin(mobileURL)).status, 403);
      for (const target of [
        mobilePath,
        `${mobileURL}&extra=1`,
        `${mobilePath}?attempt=short`,
      ]) {
        const rejected = await worker.dispatchFetch(
          "http://localhost/api/auth/sign-in/social",
          {
            method: "POST",
            headers: {
              "cf-connecting-ip": "192.0.2.42",
              "x-mobile-verifier": verifier,
              "expo-origin": `${product.scheme}://`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              provider: "apple",
              disableRedirect: true,
              callbackURL: target,
              errorCallbackURL: target,
            }),
          },
        );
        assert.equal(rejected.status, 403);
      }
      assert.equal((await apple(proof({ aud: servicesId }))).status, 401);
      for (const outcome of [
        "cancel",
        "audience",
        "nonce",
        "expired",
        "android",
        "success",
        "link",
      ]) {
        const android = outcome === "android";
        const methodsURL = "http://localhost/sign-in-methods";
        const initial =
          outcome === "link"
            ? await post(
                "link-social",
                {
                  provider: "apple",
                  callbackURL: methodsURL,
                  errorCallbackURL: methodsURL,
                },
                undefined,
                undefined,
                personalCookie,
              )
            : android
              ? await worker.dispatchFetch(
                  "http://localhost/api/auth/sign-in/social",
                  {
                    method: "POST",
                    headers: {
                      "expo-origin": `${product.scheme}://`,
                      "x-mobile-verifier": verifier,
                      "content-type": "application/json",
                    },
                    body: JSON.stringify({
                      provider: "apple",
                      disableRedirect: true,
                      callbackURL: mobileURL,
                      errorCallbackURL: mobileURL,
                    }),
                  },
                )
              : await begin();
        assert.equal(initial.status, 200);
        const url = new URL(((await initial.json()) as { url: string }).url);
        assert.equal(url.searchParams.get("client_id"), servicesId);
        const nonce = url.searchParams.get("nonce");
        assert.ok(nonce);
        const token = proof({
          aud: outcome === "audience" ? bundle : servicesId,
          nonce: outcome === "nonce" ? "wrong" : nonce,
          ...(outcome === "link" && { ...claims, sub: "web-link" }),
          ...(outcome === "expired" && { exp: 1 }),
        });
        const body = new URLSearchParams({
          state: url.searchParams.get("state")!,
        });
        if (outcome === "cancel") body.set("error", "user_cancelled_authorize");
        else body.set("code", token.token);
        if (outcome === "success")
          body.set(
            "user",
            JSON.stringify({
              name: { firstName: "PrivateName" },
              email: "private-name@example.com",
            }),
          );
        const bounce = await worker.dispatchFetch(
          url.searchParams.get("redirect_uri")!,
          {
            method: "POST",
            headers: {
              origin: "https://appleid.apple.com",
              ...(outcome === "success" && { cookie: "preferences=compact" }),
              "content-type": "application/x-www-form-urlencoded",
            },
            body: body.toString(),
            redirect: "manual",
          },
        );
        assert.equal(bounce.status, 302);
        assert.doesNotMatch(
          bounce.headers.get("location")!,
          /[?&]user=|PrivateName|private-name/,
        );
        const finish = (cookie: string) =>
          worker.dispatchFetch(bounce.headers.get("location")!, {
            headers: { cookie },
            redirect: "manual",
          });
        const proxy = (authorizationURL: string) =>
          worker.dispatchFetch(
            `http://localhost/api/auth/expo-authorization-proxy?${new URLSearchParams({ authorizationURL })}`,
            { redirect: "manual" },
          );
        const handoff = await proxy(url.href);
        if (android) {
          assert.equal(handoff.headers.get("location"), url.href);
          assert.equal(
            (await proxy(url.href + "&client_id=other")).status,
            403,
          );
        } else assert.equal(handoff.status, 403);
        const stateCookie = (android ? handoff : initial).headers
          .get("set-cookie")!
          .split(";")[0]!;
        const previous = await state();
        assert.notEqual(
          (await finish("")).headers.get("location"),
          callbackURL,
        );
        const result = await finish(stateCookie);
        if (outcome === "link") {
          assert.equal(result.headers.get("location"), methodsURL);
          assert.equal((await methods()).length, 2);
          assert.equal((await state())?.sessions, previous?.sessions);
          continue;
        }
        if (!android && outcome !== "success") {
          assert.match(result.headers.get("location")!, /sessions\?error=/);
          assert.deepEqual(await state(), previous);
          continue;
        }
        const destination = new URL(result.headers.get("location")!);
        let sessionResponse = result;
        if (android) {
          assert.doesNotMatch(
            result.headers.get("set-cookie") ?? "",
            /session_token/,
          );
          assert.match(result.headers.get("set-cookie")!, /state=; Max-Age=0/);
          const code = destination.searchParams.get("code")!;
          assert.ok(code);
          const latest = () =>
            db
              .prepare(
                "SELECT expires_at - created_at AS lifetime, user_agent FROM session WHERE user_id = ? ORDER BY created_at DESC LIMIT 1",
              )
              .bind(user.id)
              .first();
          assert.ok(Number((await latest())?.lifetime) <= 61_000);
          destination.searchParams.delete("code");
          assert.equal(destination.href, mobileURL);
          const wrong = await redeem(code, crypto.randomUUID());
          assert.equal(wrong.status, 401);
          assert.ok(!wrong.headers.has("set-cookie"));
          const attempts = await Promise.all([
            redeem(code, verifier),
            redeem(code, verifier, "replica"),
          ]);
          assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 401]);
          sessionResponse = attempts.find((r) => r.ok)!;
          assert.deepEqual(await sessionResponse.json(), { success: true });
          const active = await latest();
          assert.equal(active?.user_agent, "MobileApp/1");
          assert.ok(Number(active?.lifetime) >= 7 * 86_400_000);
          assert.equal((await proxy(url.href)).status, 403);
        } else assert.equal(destination.href, callbackURL);
        const sessionCookie = sessionResponse.headers
          .getSetCookie()
          .find((value) => value.includes("session_token="))!
          .split(";")[0]!;
        const resumed = await worker.dispatchFetch(
          "http://localhost/api/auth/get-session",
          { headers: { cookie: sessionCookie } },
        );
        const account = ((await resumed.json()) as Session).user;
        assert.equal(account.id, user.id);
        assert.equal(account.name, "Chosen");
        assert.notEqual(
          (await finish(stateCookie)).headers.get("location"),
          callbackURL,
        );
        assert.deepEqual(await state(), {
          ...previous,
          sessions: Number(previous?.sessions) + 1,
        });
      }
      const otp = await post("sign-in/email-otp", {
        email: relay,
        otp: await requestCode(relay),
      });
      assert.equal(((await otp.json()) as Session).user.id, user.id);
      const cookie = otp.headers.get("set-cookie")!.split(";")[0];
      assert.equal(
        (await post("delete-user", {}, undefined, undefined, cookie)).status,
        200,
      );
      await readCode(
        "24 hours",
        /http:\/\/localhost\/delete-account#([a-z0-9]{32})/,
      );
      await db
        .prepare("DELETE FROM user WHERE id IN (?, 'personal')")
        .bind(user.id)
        .run();
    },
  );
  await t.test(
    "both Workers share one limit per Cloudflare IP and OTP route",
    async () => {
      const routes = [
        ["email-otp/send-verification-otp", { type: "sign-in" }, 200],
        ["sign-in/email-otp", { otp: "000000" }, 400],
        ["email-otp/verify-email", { otp: "000000" }, 400],
        ["email-otp/request-password-reset", {}, 200],
        [
          "email-otp/reset-password",
          { otp: "000000", password: "NEWPASS1!" },
          400,
        ],
        [
          "email-otp/request-email-change",
          { newEmail: "new@example.com", otp: "000000" },
          401,
        ],
        [
          "email-otp/change-email",
          { newEmail: "new@example.com", otp: "000000" },
          401,
        ],
        ["sign-up/email", { name: "", password: "weak" }, 400],
        ["sign-in/email", { password: "wrong" }, 401],
      ] as const;
      for (const [path, payload, status] of routes) {
        const request = (i: number, ip = "192.0.2.1") =>
          post(
            path,
            { email: `limit${status}@example.com`, ...payload },
            ip,
            i,
          );
        const responses = await Promise.all(
          [0, 1, 2, 3].map((i) => request(i)),
        );
        assert.deepEqual(responses.map((r) => r.status).sort(), [
          status,
          status,
          status,
          429,
        ]);
        const blocked = await post(path, { email, ...payload }, "192.0.2.1", 4);
        assert.equal(blocked.status, 429);
        const retry = Number(blocked.headers.get("x-retry-after"));
        assert.ok(retry > 30 && retry <= 60);
        assert.equal((await request(5, "192.0.2.2")).status, status);
      }
      for (const elapsed of [30, 60]) {
        await db
          .prepare("UPDATE rate_limit SET last_request = ?")
          .bind(Date.now() - elapsed * 1000)
          .run();
        for (const [path, payload, status] of routes) {
          const response = await post(
            path,
            { email: "retry@example.com", ...payload },
            "192.0.2.1",
            1,
          );
          assert.equal(response.status, elapsed === 30 ? 429 : status);
          if (elapsed === 30) {
            const retry = Number(response.headers.get("x-retry-after"));
            assert.ok(retry > 0 && retry <= 30);
          }
        }
      }
    },
  );
  const ledger = "SELECT * FROM __alchemy_migrations";
  const before = (await db.prepare(ledger).all()).results;
  assert.ok(before.length);
  await worker.dispose();
  worker = start("blocked@example.com");
  const restarted = await migrateLocal(worker);
  assert.deepEqual((await restarted.prepare(ledger).all()).results, before);
  const migrations = `${dir}/migrations`;
  await cp("migrations", migrations, { recursive: true });
  const incremental = `${migrations}/20990101000000_probe`;
  await mkdir(incremental);
  await writeFile(
    `${incremental}/migration.sql`,
    "ALTER TABLE user ADD COLUMN probe text;",
  );
  await migrateLocal(worker, migrations);
  assert.deepEqual(
    await restarted
      .prepare("SELECT id, probe FROM user WHERE id = ?")
      .bind(user.id)
      .first(),
    { id: user.id, probe: null },
  );
  for (const to of [email, "unknown@example.com"]) {
    const failed = await send(to);
    assert.equal(failed.status, 200);
    assert.deepEqual(await failed.json(), { success: true });
  }
  const failures = () =>
    logs.filter((line) => line.includes("auth.email.delivery_failed")).length;
  for (let i = 0; i < 100 && failures() < 2; i++) await delay(20);
  assert.equal(failures(), 2);
  await t.test(
    "logs and public responses omit codes, addresses and credentials",
    async () => {
      const sessions = await restarted
        .prepare("SELECT token FROM session")
        .all<{ token: string }>();
      assert.equal(sessions.results.length, 2);
      const sensitive = [
        secret,
        cookie,
        "@example.com",
        "DrizzleQueryError",
        ...sessions.results.map((s) => s.token),
      ];
      const codes = new RegExp(
        `\\b(?:${[otp, previous, latest, locked, expired].join("|")})\\b`,
      );
      for (const line of [...logs, ...publicResponses]) {
        assert.ok(
          !sensitive.some((value) => line.includes(value)) && !codes.test(line),
        );
      }
    },
  );
  await t.test(
    "renewal extends expiry but not freshness at 24 hours",
    async () => {
      const day = 86_400_000;
      const created = Date.parse(initial.session.createdAt);
      const expires = Date.parse(initial.session.expiresAt);
      assert.equal(expires - created, 7 * day);
      const advance = async (time: number) => {
        await worker.dispose();
        // Node's mock timers do not affect workerd's isolated clock.
        worker = start(
          undefined,
          `globalThis.Date = class extends Date {
        static now() { return ${time}; }
        constructor(...args) { super(...(args.length ? args : [${time}])); }
      };\n`,
        );
      };
      const get = (path: string) =>
        worker.dispatchFetch(`http://localhost${path}`, {
          headers: { cookie },
        });
      const expiry = async () => {
        const response = await get("/api/auth/get-session");
        const result = (await response.json()) as typeof initial;
        return Date.parse(result.session.expiresAt);
      };
      await advance(created + day - 1);
      assert.equal(await expiry(), expires);
      assert.equal((await get("/api/auth/list-sessions")).status, 200);
      await advance(created + day);
      assert.equal(await expiry(), expires + day);
      assert.equal((await get("/api/auth/list-sessions")).status, 403);
      await advance(expires + 1);
      assert.equal((await get("/account")).status, 200);
      await advance(expires + day + 1);
      assert.equal((await get("/account")).status, 401);
    },
  );
  await t.test(
    "Google links only verified identities and preserves the OTP profile",
    async (googleTest) => {
      const { publicKey, privateKey } = generateKeyPairSync("rsa", {
        modulusLength: 2048,
      });
      const jwk = {
        ...publicKey.export({ format: "jwk" }),
        kid: "fixture",
        alg: "RS256",
      };
      const encode = (value: object) =>
        Buffer.from(JSON.stringify(value)).toString("base64url");
      const address = "google@example.com";
      const picture = "https://lh3.googleusercontent.com/a/profile";
      const token = (claims: object) => {
        const iat = Math.floor(Date.now() / 1000);
        const payload = {
          iss: "https://accounts.google.com",
          sub: "google-user",
          aud: "web.apps.googleusercontent.com",
          azp: "web.apps.googleusercontent.com",
          email: address,
          email_verified: true,
          hd: "example.com",
          name: "Google name",
          picture,
          iat,
          exp: iat + 3600,
          ...claims,
        };
        const data = `${encode({ alg: "RS256", kid: jwk.kid })}.${encode(payload)}`;
        return `${data}.${sign("sha256", Buffer.from(data), privateKey).toString("base64url")}`;
      };
      const webToken = token({});
      await worker.dispose();
      worker = start(
        undefined,
        `globalThis.fetch = async (input, init) => {
      const url = input.url ?? String(input);
      if (url === "https://www.googleapis.com/oauth2/v3/certs") return Response.json({keys:[${JSON.stringify(jwk)}]});
      if (url === "https://oauth2.googleapis.com/token") {
        const code = (await new Request(input, init).formData()).get('code');
        return Response.json({access_token:"fixture",token_type:"Bearer",expires_in:3600,id_token:code === 'fixture' ? "${webToken}" : code});
      }
      throw Error("Unexpected fetch");
    };\n`,
      );
      const database = await worker.getD1Database("DB");
      const google = async (code: string, cookie?: string) => {
        const verifier = crypto.randomUUID();
        const clientHeaders = { "cf-connecting-ip": `203.0.113.${++client}` };
        const callbackURL = `${product.scheme}:///${cookie ? "sign-in-methods" : "account"}?attempt=${crypto.randomUUID()}`;
        const start = await worker.dispatchFetch(
          `http://localhost/api/auth/${cookie ? "link-social" : "sign-in/social"}`,
          {
            method: "POST",
            headers: {
              ...clientHeaders,
              "expo-origin": `${product.scheme}://`,
              "x-mobile-verifier": verifier,
              "content-type": "application/json",
              ...(cookie && { cookie }),
            },
            body: JSON.stringify({
              provider: "google",
              disableRedirect: true,
              callbackURL,
              errorCallbackURL: callbackURL,
            }),
          },
        );
        assert.equal(start.status, 200);
        const url = new URL(((await start.json()) as { url: string }).url);
        const proxy = (authorizationURL: string) =>
          worker.dispatchFetch(
            `http://localhost/api/auth/expo-authorization-proxy?${new URLSearchParams({ authorizationURL })}`,
            { headers: clientHeaders, redirect: "manual" },
          );
        assert.equal((await proxy(url.href + "&client_id=other")).status, 403);
        const handoff = await proxy(url.href);
        assert.equal(handoff.headers.get("location"), url.href);
        const state = url.searchParams.get("state");
        const headers = {
          ...clientHeaders,
          cookie: handoff.headers.get("set-cookie")!.split(";")[0]!,
        };
        assert.equal(
          (
            await worker.dispatchFetch(
              `http://localhost/api/auth/callback/apple?state=${state}&error=access_denied`,
              { headers, redirect: "manual" },
            )
          ).status,
          403,
        );
        const result = await worker.dispatchFetch(
          `http://localhost/api/auth/callback/google?code=${code}&state=${state}`,
          { headers, redirect: "manual" },
        );
        assert.ok(result.headers.get("location")?.startsWith(callbackURL));
        const target = new URL(result.headers.get("location")!);
        assert.ok(!target.searchParams.has("cookie"));
        assert.doesNotMatch(
          result.headers.get("set-cookie") ?? "",
          /session_token/,
        );
        assert.equal((await proxy(url.href)).status, 403);
        if (!cookie && !target.searchParams.has("error")) {
          const exchange = target.searchParams.get("code");
          assert.ok(exchange);
          return redeem(exchange, verifier);
        }
        assert.ok(!target.searchParams.has("code"));
        return result;
      };
      const mobileSession = async (claims: object) => {
        const result = await google(token(claims));
        assert.equal(result.status, 200);
        return result.headers
          .getSetCookie()
          .find((c) => c.includes("session_token="))!
          .split(";")[0]!;
      };
      const otpLogin = async () =>
        post("sign-in/email-otp", {
          email: address,
          otp: await requestCode(address),
        });
      const original = await otpLogin();
      const id = ((await original.json()) as Session).user.id;
      const session = original.headers.get("set-cookie")!.split(";")[0]!;
      assert.equal(
        (
          await post(
            "update-user",
            { name: "Chosen" },
            undefined,
            undefined,
            session,
          )
        ).status,
        200,
      );
      await post("sign-out", {}, undefined, undefined, session);
      await database
        .prepare(
          "INSERT INTO user (id,name,email) VALUES ('pending','Pending','pending@example.com')",
        )
        .run();
      for (const claims of [
        { aud: "other" },
        { azp: "other" },
        { email_verified: false },
      ]) {
        const rejected = await google(token(claims));
        assert.equal(rejected.status, 302, JSON.stringify(claims));
        const target = new URL(rejected.headers.get("location")!);
        assert.equal(target.pathname, "/account");
        assert.equal(target.searchParams.get("error"), "sign_in_failed");
        assert.doesNotMatch(target.search, /session_token|error_description/);
      }
      const pending = await google(token({ email: "pending@example.com" }));
      assert.equal(
        new URL(pending.headers.get("location")!).searchParams.get("error"),
        "sign_in_failed",
      );
      assert.equal(
        await database
          .prepare("SELECT id FROM account WHERE provider_id='google'")
          .first(),
        null,
      );
      assert.equal(
        await database
          .prepare("SELECT id FROM session WHERE user_id IN (?, 'pending')")
          .bind(id)
          .first(),
        null,
      );
      const other = await mobileSession({
        sub: "other",
        email: "other-google@gmail.com",
        hd: undefined,
      });
      const otherProfile = await reloadProfile(other);
      assert.notEqual(otherProfile.id, id);
      assert.equal(otherProfile.image, picture);
      await googleTest.test(
        "a Google photo is stored only on the linked account",
        async () => {
          assert.equal(
            await database
              .prepare("SELECT image FROM user WHERE id=?")
              .bind(otherProfile.id)
              .first("image"),
            null,
          );
        },
      );
      await googleTest.test(
        "third-party Google email cannot claim an OTP account",
        async () => {
          const rejected = await google(token({ hd: undefined }));
          assert.equal(
            new URL(rejected.headers.get("location")!).searchParams.get(
              "error",
            ),
            "sign_in_failed",
          );
        },
      );
      const nativeCookie = await mobileSession({
        picture: `${picture}-native`,
      });
      assert.equal((await reloadProfile(nativeCookie)).id, id);
      assert.equal(
        (await reloadProfile(nativeCookie)).image,
        `${picture}-native`,
      );
      await post("sign-out", {}, undefined, undefined, nativeCookie);
      const callbackURL = "http://localhost/account";
      const begin = await post("sign-in/social", {
        provider: "google",
        callbackURL,
        errorCallbackURL: callbackURL,
      });
      const state = new URL(
        ((await begin.json()) as { url: string }).url,
      ).searchParams.get("state");
      const completed = await worker.dispatchFetch(
        `http://localhost/api/auth/callback/google?code=fixture&state=${state}`,
        {
          redirect: "manual",
          headers: { cookie: begin.headers.get("set-cookie")!.split(";")[0]! },
        },
      );
      assert.equal(completed.headers.get("location"), callbackURL);
      const webCookie = completed.headers
        .getSetCookie()
        .find((c) => c.includes("session_token="))!
        .split(";")[0]!;
      const reload = async (cookie: string) => {
        const user = await reloadProfile(cookie);
        assert.equal(user.id, id);
        assert.equal(user.name, "Chosen");
        return user.image;
      };
      assert.equal(await reload(webCookie), picture);
      const otp = await otpLogin();
      assert.equal(((await otp.json()) as Session).user.name, "Chosen");
      const otpCookie = otp.headers.get("set-cookie")!.split(";")[0]!;
      assert.equal(await reload(otpCookie), picture);
      await database
        .prepare("UPDATE user SET image = ? WHERE id = ?")
        .bind(picture, id)
        .run();
      const link = (body: object) =>
        post(
          "link-social",
          { provider: "google", ...body },
          undefined,
          undefined,
          webCookie,
        );
      const stored = (subject: string) =>
        database
          .prepare(
            "SELECT id, id_token FROM account WHERE user_id=? AND provider_id='google' AND account_id=?",
          )
          .bind(id, subject)
          .first<{ id: string; id_token: string }>();
      const nativeToken = token({
        sub: "native",
        hd: undefined,
        picture: `${picture}-linked`,
      });
      assert.equal(
        (
          await post("sign-in/social", {
            provider: "google",
            idToken: { token: nativeToken },
          })
        ).status,
        403,
      );
      assert.equal(
        (await link({ idToken: { token: nativeToken } })).status,
        403,
      );
      const mismatch = await google(
        token({ email: "different@example.com" }),
        webCookie,
      );
      const failedLink = new URL(mismatch.headers.get("location")!);
      assert.equal(failedLink.searchParams.get("error"), "link_failed");
      assert.equal(failedLink.searchParams.has("error_description"), false);
      const mobileLink = await google(nativeToken, webCookie);
      assert.equal(
        new URL(mobileLink.headers.get("location")!).pathname,
        "/sign-in-methods",
      );
      assert.equal((await stored("native"))?.id_token, nativeToken);
      const accountId = (await stored("google-user"))!.id;
      await googleTest.test(
        "the newest Google link supplies the photo",
        async () => {
          await database
            .prepare("UPDATE account SET created_at=1 WHERE id=?")
            .bind(accountId)
            .run();
          assert.equal(await reload(webCookie), `${picture}-linked`);
        },
      );
      assert.equal(
        (
          await post(
            "unlink-account",
            { accountId },
            undefined,
            undefined,
            webCookie,
          )
        ).status,
        200,
      );
      assert.equal(await stored("google-user"), null);
      assert.equal(await reload(webCookie), `${picture}-linked`);
      const nativeId = (await stored("native"))!.id;
      // OTP alone is not a linked account. Keep Apple as a sign-in method.
      await database
        .prepare(
          "INSERT INTO account (id, account_id, provider_id, user_id, updated_at) VALUES ('other-link', 'other-sub', 'apple', ?, ?)",
        )
        .bind(id, Date.now())
        .run();
      assert.equal(
        (
          await post(
            "unlink-account",
            { accountId: nativeId },
            undefined,
            undefined,
            webCookie,
          )
        ).status,
        200,
      );
      assert.equal(await reload(webCookie), null);
      const next = await otpLogin();
      assert.equal(
        await reload(next.headers.get("set-cookie")!.split(";")[0]!),
        null,
      );
      const methodsURL = "http://localhost/sign-in-methods";
      assert.equal(
        (
          await link({
            callbackURL: methodsURL,
            errorCallbackURL: "http://localhost/account",
          })
        ).status,
        403,
      );
      const webLink = async (result: string, changeEmail = false) => {
        const startLink = await link({
          callbackURL: methodsURL,
          errorCallbackURL: methodsURL,
        });
        const linkState = new URL(
          ((await startLink.json()) as { url: string }).url,
        ).searchParams.get("state");
        if (changeEmail)
          await database
            .prepare("UPDATE user SET email='changed@example.com' WHERE id=?")
            .bind(id)
            .run();
        return worker.dispatchFetch(
          `http://localhost/api/auth/callback/google?${result}&state=${linkState}`,
          {
            redirect: "manual",
            headers: {
              cookie: startLink.headers.get("set-cookie")!.split(";")[0]!,
            },
          },
        );
      };
      const canceled = await webLink(
        "error=access_denied&error_description=private",
      );
      assert.equal(
        canceled.headers.get("location"),
        `${methodsURL}?error=link_failed`,
      );
      assert.equal(await stored("google-user"), null);
      await googleTest.test(
        "a pending link cannot follow an email change",
        async () => {
          const stale = await webLink("code=fixture", true);
          await database
            .prepare("UPDATE user SET email=? WHERE id=?")
            .bind(address, id)
            .run();
          assert.equal(
            stale.headers.get("location"),
            `${methodsURL}?error=link_failed`,
          );
          assert.equal(await stored("google-user"), null);
        },
      );
      const finish = await webLink("code=fixture");
      assert.equal(finish.headers.get("location"), methodsURL);
      assert.equal((await stored("google-user"))?.id_token, webToken);
      assert.equal(await reload(webCookie), picture);
      assert.equal(
        (await reloadProfile(await mobileSession({ hd: undefined }))).id,
        id,
      );
      const googleLink = (await stored("google-user"))!;
      await worker.dispose();
      worker = start(undefined, "", "");
      const unlink = (accountId: string) =>
        post("unlink-account", { accountId }, undefined, undefined, webCookie);
      assert.equal((await unlink("other-link")).status, 400);
      assert.equal((await unlink(googleLink.id)).status, 200);
    },
  );
});
