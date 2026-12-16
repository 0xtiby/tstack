import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { Miniflare } from "miniflare";
import { build } from "../scripts/build.ts";
import { compatibility } from "../src/worker-config.ts";
import { applyMigrations, authFixture } from "./auth-fixture.ts";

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
    await applyMigrations(db);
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
    await applyMigrations(db);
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

test("persistent migrations and sessions survive Worker restart without restoring revoked access", async () => {
  const path = await mkdtemp("dist/identity-persistence-");
  let fixture = await authFixture({ persistencePath: path });
  try {
    assert.equal((await fixture.register("restart@example.com")).status, 200);
    assert.equal((await fixture.verify("restart@example.com")).status, 302);
    const cookie = await fixture.signIn("restart@example.com");
    await fixture.migrate();
    await fixture.worker.dispose();
    fixture = await authFixture({ persistencePath: path });
    assert.equal((await fixture.getSession(cookie)).status, 200);
    assert.ok(await (await fixture.getSession(cookie)).json());
    assert.equal(
      await fixture.db
        .prepare("SELECT count(*) FROM organization")
        .first("count(*)"),
      1,
    );
    assert.equal((await fixture.post("sign-out", {}, cookie)).status, 200);
    await fixture.db
      .prepare("ALTER TABLE organization ADD COLUMN rollback_probe TEXT")
      .run();
    await fixture.worker.dispose();
    fixture = await authFixture({ persistencePath: path });
    assert.equal(await (await fixture.getSession(cookie)).json(), null);
  } finally {
    await fixture.worker.dispose();
    await rm(path, { recursive: true, force: true });
  }
});

test("expiry, resend limits and a failed provisioning write preserve the verification boundary", async () => {
  const fixture = await authFixture();
  const { db, register, post, latestMail, verify, worker } = fixture;
  try {
    const email = "recovery@example.com";
    assert.equal((await register(email)).status, 200);
    await Promise.all(
      Array.from({ length: 3 }, () =>
        post("send-verification-email", { email }),
      ),
    );
    assert.equal(
      await db.prepare("SELECT count(*) FROM test_mail").first("count(*)"),
      1,
    );
    const original = await latestMail(email);
    assert.ok(original);
    const claims = JSON.parse(
      Buffer.from(
        new URL(original).searchParams.get("token")!.split(".")[1],
        "base64url",
      ).toString(),
    );
    assert.equal(claims.exp - claims.iat, 86400);
    await db
      .prepare("UPDATE email_link SET expires_at = ?")
      .bind(Date.now() - 1)
      .run();
    assert.equal((await verify(email)).status, 400);
    assert.equal(
      await db.prepare("SELECT count(*) FROM organization").first("count(*)"),
      0,
    );
    // This fixture bypasses the 60-second throttle. Native JWT iat has second precision.
    await setTimeout(1100);
    await db.prepare("UPDATE email_throttle SET sent_at = 0").run();
    await post("send-verification-email", { email });
    await db
      .prepare(
        "CREATE TRIGGER test_provision_failure BEFORE INSERT ON member BEGIN SELECT RAISE(ABORT, 'injected failure'); END",
      )
      .run();
    assert.equal((await verify(email)).status, 500);
    assert.equal(
      await db
        .prepare("SELECT email_verified FROM user WHERE email = ?")
        .bind(email)
        .first("email_verified"),
      0,
    );
    assert.equal(
      await db.prepare("SELECT count(*) FROM organization").first("count(*)"),
      0,
    );
    assert.equal(
      await db
        .prepare("SELECT count(*) FROM identity_provision")
        .first("count(*)"),
      0,
    );
    await db.prepare("DROP TRIGGER test_provision_failure").run();
    await setTimeout(1100);
    await db.prepare("UPDATE email_throttle SET sent_at = 0").run();
    await post("send-verification-email", { email });
    assert.equal((await verify(email)).status, 302);
    await db
      .prepare("UPDATE user SET email_verified = 0 WHERE email = ?")
      .bind(email)
      .run();
    await setTimeout(1100);
    await db.prepare("UPDATE email_throttle SET sent_at = 0").run();
    await post("send-verification-email", { email });
    assert.equal((await verify(email)).status, 302);
    assert.equal(
      await db.prepare("SELECT count(*) FROM organization").first("count(*)"),
      1,
    );
  } finally {
    await worker.dispose();
  }
});

test("mail failure is recoverable and never verifies the account", async () => {
  const path = await mkdtemp("dist/identity-mail-");
  let fixture = await authFixture({ persistencePath: path, mailFailure: true });
  try {
    assert.equal((await fixture.register("mail@example.com")).status, 200);
    assert.equal(await fixture.latestMail("mail@example.com"), null);
    assert.equal(
      await fixture.db
        .prepare("SELECT count(*) FROM email_link")
        .first("count(*)"),
      0,
    );
    assert.equal(
      await fixture.db
        .prepare("SELECT count(*) FROM email_throttle")
        .first("count(*)"),
      0,
    );
    await fixture.worker.dispose();
    fixture = await authFixture({ persistencePath: path });
    assert.equal(
      (
        await fixture.post("send-verification-email", {
          email: "mail@example.com",
        })
      ).status,
      200,
    );
    assert.equal((await fixture.verify("mail@example.com")).status, 302);
  } finally {
    await fixture.worker.dispose();
    await rm(path, { recursive: true, force: true });
  }
});

test("logout reports persistent revocation failures instead of claiming success", async () => {
  const fixture = await authFixture();
  try {
    await fixture.register("logout-failure@example.com");
    await fixture.verify("logout-failure@example.com");
    const cookie = await fixture.signIn("logout-failure@example.com");
    const rejected = await fixture.worker.dispatchFetch(
      "http://api/api/auth/sign-out",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Origin: "https://untrusted.example",
          Cookie: cookie,
        },
        body: "{}",
      },
    );
    assert.equal(rejected.status, 403);
    assert.ok(await (await fixture.getSession(cookie)).json());
    await fixture.db
      .prepare(
        "CREATE TRIGGER fail_revoke BEFORE DELETE ON session BEGIN SELECT RAISE(ABORT, 'injected revoke failure'); END",
      )
      .run();
    assert.equal((await fixture.post("sign-out", {}, cookie)).status, 500);
    await fixture.db.prepare("DROP TRIGGER fail_revoke").run();
    assert.equal((await fixture.post("sign-out", {}, cookie)).status, 200);
    assert.equal(await (await fixture.getSession(cookie)).json(), null);
  } finally {
    await fixture.worker.dispose();
  }
});

test("an interrupted credential registration can retry without replacing an established password", async () => {
  const fixture = await authFixture();
  try {
    await fixture.db
      .prepare(
        "CREATE TRIGGER fail_credential BEFORE INSERT ON account BEGIN SELECT RAISE(ABORT, 'injected credential failure'); END",
      )
      .run();
    assert.equal((await fixture.register("partial@example.com")).status, 500);
    await fixture.db.prepare("DROP TRIGGER fail_credential").run();
    assert.equal((await fixture.register("partial@example.com")).status, 200);
    assert.equal((await fixture.verify("partial@example.com")).status, 302);
    await fixture.signIn("partial@example.com");
    await fixture.register("established@example.com");
    await fixture.post("sign-up/email", {
      email: "established@example.com",
      name: "Replacement",
      password: "different-password-attempt",
    });
    await fixture.verify("established@example.com");
    await fixture.signIn("established@example.com");
    assert.equal(
      await fixture.db.prepare("SELECT count(*) FROM user").first("count(*)"),
      2,
    );
    assert.equal(
      await fixture.db
        .prepare("SELECT count(*) FROM organization")
        .first("count(*)"),
      2,
    );
  } finally {
    await fixture.worker.dispose();
  }
});
