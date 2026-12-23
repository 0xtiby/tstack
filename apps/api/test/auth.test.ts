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
  const start = (from = "login@example.com") =>
    new Miniflare({
      handleStructuredLogs: (log) => logs.push(log.message),
      resourcePersistencePath: `${dir}/state`,
      resourceTmpPath: dir,
      workers: [
        {
          config: {
            name: "api",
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
                value: randomBytes(32).toString("hex"),
              },
              BETTER_AUTH_URL: { type: "text", value: "http://api" },
              EMAIL_FROM: { type: "text", value: from },
            },
            manifest: {
              mainModule: "worker.js",
              modules: { "worker.js": { type: "esm", contents } },
            },
          },
        },
      ],
    });
  let worker = start();
  t.after(() => worker.dispose());
  const email = "reader@example.com";
  const post = (path: string, body: object) =>
    worker.dispatchFetch(`http://api/api/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://api" },
      body: JSON.stringify(body),
    });
  const send = (to = email) =>
    post("email-otp/send-verification-otp", { email: to, type: "sign-in" });
  const verify = (otp: string) => post("sign-in/email-otp", { email, otp });
  const seen = new Set<string>();
  async function requestCode() {
    const response = await send();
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
  assert.equal((await verify(otp)).status, 400);
  const next = await verify(await requestCode());
  assert.equal(((await next.json()) as Session).user.id, user.id);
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
    await restarted.prepare("SELECT id, probe FROM user").first(),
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
  const codeInLog = new RegExp(`\\b${otp}\\b`);
  assert.ok(
    !logs.some(
      (line) =>
        line.includes(email) ||
        codeInLog.test(line) ||
        line.includes(cookie) ||
        line.includes("DrizzleQueryError"),
    ),
  );
});
