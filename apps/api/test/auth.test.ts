import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { accountGetCurrent, configureSdk } from "@tstack/sdk";
import { Miniflare } from "miniflare";
import { build } from "../scripts/build.ts";
import { migrateLocal } from "../scripts/migrate-local.ts";
import { compatibility } from "../src/worker-config.ts";

type Session = { user: { id: string; emailVerified: boolean; name: string } };

test("email sign-in on the bundled Worker", async (t) => {
  const dir = await mkdtemp(".alchemy-auth-");
  t.after(() => rm(dir, { recursive: true, force: true }));
  await build("src/worker.ts", dir);
  const contents = await readFile(`${dir}/worker.js`, "utf8");
  assert.ok(
    !/react-dom|react\.transitional\.element|renderToStaticMarkup|@react-email/.test(
      contents,
    ),
  );
  const logs: string[] = [];
  const secret = randomBytes(32).toString("hex");
  const start = (from = "login@example.com") =>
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
                BETTER_AUTH_URL: { type: "text", value: "http://api" },
                EMAIL_FROM: { type: "text", value: from },
              },
              manifest: {
                mainModule: "worker.js",
                modules: { "worker.js": { type: "esm", contents } },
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
  ) => {
    const response = await worker.dispatchFetch(`http://api/api/auth/${path}`, {
      method: "POST",
      headers: {
        "MF-Route-Override": index % 2 ? "replica" : "api",
        origin: "http://api",
        "content-type": "application/json",
        "cf-connecting-ip": ip,
        "x-forwarded-for": `198.51.100.${index}`,
        "x-real-ip": `198.51.100.${index}`,
        forwarded: `for=198.51.100.${index}`,
      },
      body: JSON.stringify(body),
    });
    if (!response.ok || path !== "sign-in/email-otp") {
      assert.ok(!response.headers.has("set-cookie"));
      publicResponses.push(
        await response.clone().text(),
        JSON.stringify([...response.headers]),
      );
    }
    return response;
  };
  const send = (to = email) =>
    post("email-otp/send-verification-otp", { email: to, type: "sign-in" });
  const verify = (otp: string) => post("sign-in/email-otp", { email, otp });
  const seen = new Set<string>();
  async function requestCode(to = email) {
    const response = await send(to);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true });
    for (let i = 0; i < 100; i++) {
      const files = (await readdir(dir, { recursive: true })).filter(
        (f) => !seen.has(f),
      );
      const html = files.find((f) => f.endsWith(".html"));
      const text = files.find((f) => f.endsWith(".txt"));
      if (html && text) {
        const code = (await readFile(`${dir}/${text}`, "utf8")).match(
          /\b\d{6}\b/,
        )?.[0];
        if (code && (await readFile(`${dir}/${html}`, "utf8")).includes(code)) {
          seen.add(html);
          seen.add(text);
          return code;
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
    404,
  );
  const attempts = await Promise.all([verify(otp), verify(otp)]);
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 400]);
  const login = attempts.find((r) => r.ok)!;
  const { user } = (await login.json()) as Session;
  assert.ok(user.id && user.emailVerified && user.name === "");
  const cookie = login.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie);
  const session = await worker.dispatchFetch(
    "http://api/api/auth/get-session",
    { headers: { cookie } },
  );
  assert.equal(((await session.json()) as Session).user.id, user.id);
  await t.test(
    "the SDK isolates concurrent accounts and sign-out revokes only its session",
    async () => {
      configureSdk((await worker.ready).href);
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
      const [first, second] = await Promise.all([
        account(cookie),
        account(otherCookie),
      ]);
      assert.deepEqual(first.data, { id: user.id, email });
      assert.deepEqual(second.data, {
        id: ((await other.json()) as Session).user.id,
        email: otherEmail,
      });
      assert.equal(first.headers.get("cache-control"), "no-store");
      const signOut = (origin: string) =>
        worker.dispatchFetch("http://api/api/auth/sign-out", {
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
        worker.dispatchFetch("http://api/api/auth/update-user", {
          method: "POST",
          headers: {
            cookie: token,
            origin: "http://api",
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });
      const read = async (token: string) => {
        const response = await worker.dispatchFetch(
          "http://api/api/auth/get-session",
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
        "http://api/api/auth/sign-out",
        {
          method: "POST",
          headers: {
            cookie: token,
            origin: "http://api",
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
    "both Workers share one limit per Cloudflare IP and OTP route",
    async () => {
      const routes = [
        ["email-otp/send-verification-otp", { type: "sign-in" }, 200],
        ["sign-in/email-otp", { otp: "000000" }, 400],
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
});
