import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import { Miniflare } from "miniflare";
import { build } from "../scripts/build.ts";
import { compatibility } from "../src/worker-config.ts";

test("a local Worker registers an unverified account without granting a session", async () => {
  await build();
  const worker = new Miniflare({
    workers: [
      {
        config: {
          name: "auth",
          compatibilityDate: compatibility.date,
          compatibilityFlags: compatibility.flags,
          env: {
            IDENTITY_DB: { type: "d1", id: "identity-test" },
            EMAIL: { type: "send-email" },
            BETTER_AUTH_URL: { type: "text", value: "http://api" },
            BETTER_AUTH_SECRET: {
              type: "text",
              value: "test-only-secret-with-at-least-32-characters",
            },
            EMAIL_FROM: { type: "text", value: "auth@example.com" },
          },
          manifest: {
            mainModule: "worker.js",
            modules: {
              "worker.js": {
                type: "esm",
                contents: await readFile("dist/worker.js", "utf8"),
              },
            },
          },
        },
      },
    ],
  });
  try {
    const db = await worker.getD1Database("IDENTITY_DB");
    for (const file of (await readdir("drizzle"))
      .filter((name) => name.endsWith(".sql"))
      .sort()) {
      const sql = await readFile(`drizzle/${file}`, "utf8");
      for (const statement of sql
        .split("--> statement-breakpoint")
        .filter((value) => value.trim())) {
        await db.prepare(statement).run();
      }
    }
    const response = await worker.dispatchFetch(
      "http://api/api/auth/sign-up/email",
      {
        method: "POST",
        headers: { "content-type": "application/json", Origin: "http://api" },
        body: JSON.stringify({
          name: "Alice",
          email: "alice@example.com",
          password: "a-long-test-password",
        }),
      },
    );
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal(
      ((await response.json()) as { token: string | null }).token,
      null,
    );
    assert.equal(
      await db
        .prepare('SELECT count(*) AS count FROM "organization"')
        .first("count"),
      0,
    );
    const session = await worker.dispatchFetch(
      "http://api/api/auth/get-session",
    );
    assert.equal(await session.json(), null);
    assert.deepEqual(
      await (await worker.dispatchFetch("http://api/health")).json(),
      { status: "ok" },
    );
  } finally {
    await worker.dispose();
  }
});

test("verification is single use and provisions exactly one owned organization", async () => {
  await build("test/fixtures/auth-worker.ts", "dist/auth-test");
  const worker = new Miniflare({
    workers: [
      {
        config: {
          name: "auth-flow",
          compatibilityDate: compatibility.date,
          compatibilityFlags: compatibility.flags,
          env: {
            IDENTITY_DB: { type: "d1", id: "identity-flow" },
            BETTER_AUTH_URL: { type: "text", value: "http://api" },
            BETTER_AUTH_SECRET: {
              type: "text",
              value: "test-only-secret-with-at-least-32-characters",
            },
          },
          manifest: {
            mainModule: "worker.js",
            modules: {
              "worker.js": {
                type: "esm",
                contents: await readFile("dist/auth-test/worker.js", "utf8"),
              },
            },
          },
        },
      },
    ],
  });
  try {
    const db = await worker.getD1Database("IDENTITY_DB");
    for (const file of (await readdir("drizzle"))
      .filter((name) => name.endsWith(".sql"))
      .sort()) {
      for (const statement of (await readFile(`drizzle/${file}`, "utf8"))
        .split("--> statement-breakpoint")
        .filter((value) => value.trim()))
        await db.prepare(statement).run();
    }
    await db.prepare("CREATE TABLE test_mail(address TEXT, body TEXT)").run();
    const post = (path: string, body: object, cookie = "") =>
      worker.dispatchFetch(`http://api/api/auth/${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Origin: "http://api",
          Cookie: cookie,
        },
        body: JSON.stringify(body),
      });
    for (const name of ["alice", "bob"]) {
      const email = `${name}@example.com`;
      assert.equal(
        (
          await post("sign-up/email", {
            name,
            email,
            password: "a-long-test-password",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await post("sign-in/email", {
            email,
            password: "a-long-test-password",
          })
        ).status,
        403,
      );
      const url = await db
        .prepare("SELECT body FROM test_mail WHERE address = ?")
        .bind(email)
        .first<string>("body");
      assert.ok(url);
      const results = await Promise.all([
        worker.dispatchFetch(url, { redirect: "manual" }),
        worker.dispatchFetch(url, { redirect: "manual" }),
      ]);
      assert.deepEqual(
        results.map((response) => response.status).sort(),
        [302, 400],
      );
      assert.equal((await worker.dispatchFetch(url)).status, 400);
    }
    const organizations = await db
      .prepare(
        "SELECT m.role, u.email FROM member m JOIN user u ON u.id = m.user_id",
      )
      .all();
    assert.deepEqual(
      organizations.results
        .map(({ role, email }) => ({ role, email }))
        .sort((a, b) => String(a.email).localeCompare(String(b.email))),
      [
        { role: "owner", email: "alice@example.com" },
        { role: "owner", email: "bob@example.com" },
      ],
    );
    const signIn = async (email: string) => {
      const response = await post("sign-in/email", {
        email,
        password: "a-long-test-password",
      });
      assert.equal(response.status, 200);
      return response.headers
        .getSetCookie()
        .map((cookie) => cookie.split(";")[0])
        .join("; ");
    };
    const alice = await signIn("alice@example.com");
    const bob = await signIn("bob@example.com");
    assert.equal((await post("sign-out", {}, alice)).status, 200);
    assert.equal(
      await (
        await worker.dispatchFetch("http://api/api/auth/get-session", {
          headers: { Cookie: alice },
        })
      ).json(),
      null,
    );
    const remaining = await worker.dispatchFetch(
      "http://api/api/auth/get-session",
      { headers: { Cookie: bob } },
    );
    assert.equal(
      ((await remaining.json()) as { user: { email: string } }).user.email,
      "bob@example.com",
    );
  } finally {
    await worker.dispose();
  }
});
