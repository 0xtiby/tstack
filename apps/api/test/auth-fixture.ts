import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { Miniflare } from "miniflare";
import { build } from "../scripts/build.ts";
import { compatibility } from "../src/worker-config.ts";

let bundle: Promise<unknown> | undefined;

export async function applyMigrations(
  db: Awaited<ReturnType<Miniflare["getD1Database"]>>,
  through?: string,
) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS test_migration(name TEXT PRIMARY KEY, hash TEXT NOT NULL)",
    )
    .run();
  for (const directory of (await readdir("drizzle")).sort()) {
    if (through && directory > through) break;
    const sql = await readFile(`drizzle/${directory}/migration.sql`, "utf8");
    const hash = createHash("sha256").update(sql).digest("hex");
    const previous = await db
      .prepare("SELECT hash FROM test_migration WHERE name = ?")
      .bind(directory)
      .first("hash");
    if (previous) {
      assert.equal(previous, hash, `Applied migration ${directory} changed`);
      continue;
    }
    await db.batch([
      ...sql
        .split("--> statement-breakpoint")
        .filter((value) => value.trim())
        .map((statement) => db.prepare(statement)),
      db
        .prepare("INSERT INTO test_migration(name, hash) VALUES (?, ?)")
        .bind(directory, hash),
    ]);
  }
}

export async function authFixture(
  options: {
    persistencePath?: string;
    mailFailure?: boolean;
    clock?: boolean;
    organizationWriteRace?: boolean;
    organizationContextProbe?: boolean;
    organizationMode?: "individual" | "collaborative";
    migrationThrough?: string;
  } = {},
) {
  await (bundle ??= build("test/fixtures/auth-worker.ts", "dist/auth-fixture"));
  const config = {
    name: "identity-fixture",
    compatibilityDate: compatibility.date,
    compatibilityFlags: compatibility.flags,
    env: {
      IDENTITY_DB: { type: "d1" as const, id: "identity-fixture" },
      BETTER_AUTH_URL: { type: "text" as const, value: "http://api" },
      BETTER_AUTH_SECRET: {
        type: "text" as const,
        value: "test-only-secret-with-at-least-32-characters",
      },
      MAIL_FAIL: {
        type: "text" as const,
        value: String(options.mailFailure ?? false),
      },
      TEST_CLOCK: {
        type: "text" as const,
        value: String(options.clock ?? false),
      },
      ORGANIZATION_WRITE_RACE: {
        type: "text" as const,
        value: String(options.organizationWriteRace ?? false),
      },
      ORGANIZATION_CONTEXT_PROBE: {
        type: "text" as const,
        value: String(options.organizationContextProbe ?? false),
      },
      AUTH_ORGANIZATION_MODE: {
        type: "text" as const,
        value: options.organizationMode ?? "collaborative",
      },
    },
    manifest: {
      mainModule: "worker.js",
      modules: {
        "worker.js": {
          type: "esm" as const,
          contents: await readFile("dist/auth-fixture/worker.js", "utf8"),
        },
      },
    },
  };
  const worker = new Miniflare({
    resourcePersistencePath: options.persistencePath,
    workers: [{ config }],
  });
  const db = await worker.getD1Database("IDENTITY_DB");
  const migrate = () => applyMigrations(db);
  await applyMigrations(db, options.migrationThrough);
  await db
    .prepare("CREATE TABLE IF NOT EXISTS test_mail(address TEXT, body TEXT)")
    .run();
  let now = Date.now();
  const clockHeaders = () =>
    options.clock ? { "x-test-time": String(now) } : {};
  if (options.organizationWriteRace)
    await db
      .prepare("CREATE TABLE test_organization_revoke(member_id TEXT)")
      .run();
  if (options.organizationContextProbe)
    await db
      .prepare("CREATE TABLE test_organization_context_probe(checked INTEGER)")
      .run();
  const post = (path: string, body: object, cookie = "") =>
    worker.dispatchFetch(`http://api/api/auth/${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Origin: "http://api",
        Cookie: cookie,
        ...clockHeaders(),
      },
      body: JSON.stringify(body),
    });
  const register = (email: string) =>
    post("sign-up/email", {
      email,
      name: email.split("@")[0],
      password: "a-long-test-password",
    });
  const latestMail = (email: string) =>
    db
      .prepare(
        "SELECT body FROM test_mail WHERE address = ? ORDER BY rowid DESC LIMIT 1",
      )
      .bind(email)
      .first<string>("body");
  const verify = async (email: string) => {
    const link = await latestMail(email);
    assert.ok(link, "Expected a captured verification link");
    return worker.dispatchFetch(link, { redirect: "manual" });
  };
  const signIn = async (email: string) => {
    const response = await post("sign-in/email", {
      email,
      password: "a-long-test-password",
    });
    assert.equal(response.status, 200, await response.clone().text());
    return response.headers
      .getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .join("; ");
  };
  const getSession = (cookie: string) =>
    worker.dispatchFetch("http://api/api/auth/get-session", {
      headers: { Cookie: cookie, ...clockHeaders() },
    });
  return {
    worker,
    db,
    post,
    register,
    latestMail,
    verify,
    signIn,
    getSession,
    migrate,
    advanceTime: (milliseconds: number) => {
      now += milliseconds;
    },
  };
}
