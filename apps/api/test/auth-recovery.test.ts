import assert from "node:assert/strict";
import { test } from "node:test";
import { authFixture } from "./auth-fixture.ts";

test("password recovery is neutral, throttled, single use and revokes both devices", async () => {
  const f = await authFixture();
  try {
    const email = "recovery@example.com";
    await f.register(email);
    assert.equal((await f.verify(email)).status, 302);
    const devices = [await f.signIn(email), await f.signIn(email)];
    await f.db.prepare("DELETE FROM email_throttle").run();
    const request = (address: string) =>
      f.post("request-password-reset", {
        email: address,
        redirectTo: "http://api/reset-password",
      });
    assert.equal(
      (
        await f.post("request-password-reset", {
          email,
          redirectTo: "https://attacker.example/reset-password",
        })
      ).status,
      403,
    );
    const known = await request(email);
    const unknown = await request("unknown@example.com");
    assert.equal(known.status, 200, await known.clone().text());
    assert.equal(unknown.status, 200);
    assert.deepEqual(await known.json(), await unknown.json());
    const link = await f.latestMail(email);
    assert.ok(link);
    assert.equal(new URL(link).pathname, "/reset-password");
    assert.equal(new URL(link).search, "");
    const token = new URLSearchParams(new URL(link).hash.slice(1)).get("token");
    assert.ok(token);
    await Promise.all([request(email), request(email.toUpperCase())]);
    assert.equal(await f.latestMail(email), link);
    assert.equal(await f.latestMail("unknown@example.com"), null);
    assert.equal(
      await f.db
        .prepare("SELECT count(*) AS n FROM test_mail WHERE address = ?")
        .bind(email)
        .first("n"),
      2,
    );
    const verification = await f.db
      .prepare("SELECT expires_at FROM verification WHERE identifier = ?")
      .bind(`reset-password:${token}`)
      .first<number>("expires_at");
    assert.ok(
      verification && Math.abs(verification - Date.now() - 3_600_000) < 10_000,
    );
    const newPassword = "a-different-recovered-password";
    const results = await Promise.all([
      f.post("reset-password", { token, newPassword }),
      f.post("reset-password", {
        token,
        newPassword: "a-racing-other-password",
      }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
    const winningPassword =
      results[0].status === 200 ? newPassword : "a-racing-other-password";
    for (const cookie of devices)
      assert.equal(await (await f.getSession(cookie)).json(), null);
    assert.equal(
      (await f.post("reset-password", { token, newPassword })).status,
      400,
    );
    assert.equal(
      (
        await f.post("sign-in/email", {
          email,
          password: "a-long-test-password",
        })
      ).status,
      401,
    );
    assert.equal(
      (await f.post("sign-in/email", { email, password: winningPassword }))
        .status,
      200,
    );
    assert.equal(
      await f.db.prepare("SELECT count(*) AS n FROM member").first("n"),
      1,
    );
  } finally {
    await f.worker.dispose();
  }
});

test("a verified passwordless account adds a password only with fresh proof", async () => {
  const f = await authFixture();
  try {
    const email = "passwordless@example.com";
    await f.register(email);
    await f.verify(email);
    const cookie = await f.signIn(email);
    await f.db.prepare("DELETE FROM account").run();
    const newPassword = "a-new-passwordless-password";
    assert.equal((await f.post("set-password", { newPassword })).status, 401);
    const result = await f.post("set-password", { newPassword }, cookie);
    assert.equal(result.status, 200, await result.clone().text());
    assert.equal(
      (
        await f.post(
          "set-password",
          { newPassword: "another-password" },
          cookie,
        )
      ).status,
      400,
    );
    assert.equal(
      (await f.post("sign-in/email", { email, password: newPassword })).status,
      200,
    );
    await f.db.prepare("DELETE FROM account").run();
    await f.db
      .prepare("UPDATE session SET created_at = ?")
      .bind(Date.now() - 15 * 60_000)
      .run();
    assert.equal(
      (await f.post("set-password", { newPassword }, cookie)).status,
      403,
    );
    assert.equal(
      await f.db.prepare("SELECT count(*) AS n FROM account").first("n"),
      0,
    );
    await f.db
      .prepare("UPDATE session SET created_at = ?")
      .bind(Date.now())
      .run();
    await f.db.prepare("UPDATE user SET email_verified = 0").run();
    assert.equal(
      (await f.post("set-password", { newPassword }, cookie)).status,
      403,
    );
    assert.equal(
      await f.db.prepare("SELECT count(*) AS n FROM member").first("n"),
      1,
    );
  } finally {
    await f.worker.dispose();
  }
});

test("email changes retain the old address until single-use verification and preserve membership", async () => {
  const f = await authFixture();
  try {
    const email = "old@example.com";
    await f.register(email);
    await f.verify(email);
    await f.register("taken@example.com");
    await f.verify("taken@example.com");
    const cookie = await f.signIn(email);
    const membership = (
      await f.db.prepare("SELECT * FROM member ORDER BY id").all()
    ).results;
    const currentEmail = async () =>
      (
        (await (await f.getSession(cookie)).json()) as {
          user: { email: string };
        }
      ).user.email;
    assert.equal(
      (await f.post("change-email", { newEmail: "taken@example.com" }, cookie))
        .status,
      200,
    );
    assert.equal(await currentEmail(), email);
    assert.equal(
      (
        await f.post(
          "change-email",
          { newEmail: "replacement@example.com" },
          cookie,
        )
      ).status,
      200,
    );
    const link = await f.latestMail("replacement@example.com");
    assert.ok(link);
    assert.equal(await currentEmail(), email);
    assert.equal(
      (
        await f.post("sign-in/email", {
          email,
          password: "a-long-test-password",
        })
      ).status,
      200,
    );
    const results = await Promise.all([
      f.worker.dispatchFetch(link, { redirect: "manual" }),
      f.worker.dispatchFetch(link, { redirect: "manual" }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [302, 400]);
    assert.equal(await currentEmail(), "replacement@example.com");
    assert.equal(
      (await f.worker.dispatchFetch(link, { redirect: "manual" })).status,
      400,
    );
    assert.deepEqual(
      (await f.db.prepare("SELECT * FROM member ORDER BY id").all()).results,
      membership,
    );
    assert.equal(
      (
        await f.post("sign-in/email", {
          email,
          password: "a-long-test-password",
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await f.post("sign-in/email", {
          email: "replacement@example.com",
          password: "a-long-test-password",
        })
      ).status,
      200,
    );

    let previousLink = link;
    for (let i = 0; i < 3; i++) {
      await f.db.prepare("DELETE FROM email_throttle").run();
      await f.post("change-email", { newEmail: email }, cookie);
      await f.verify(email);
      await f.db.prepare("DELETE FROM email_throttle").run();
      await f.post(
        "change-email",
        { newEmail: "replacement@example.com" },
        cookie,
      );
      // Returning to the same pair of addresses must not revive a spent link.
      assert.equal(
        (await f.worker.dispatchFetch(previousLink, { redirect: "manual" }))
          .status,
        400,
      );
      previousLink = (await f.latestMail("replacement@example.com"))!;
      assert.equal(
        (await f.worker.dispatchFetch(previousLink, { redirect: "manual" }))
          .status,
        302,
      );
    }

    await f.post("change-email", { newEmail: "expired@example.com" }, cookie);
    const expiredLink = await f.latestMail("expired@example.com");
    assert.ok(expiredLink);
    await f.db
      .prepare("UPDATE email_link SET expires_at = ?")
      .bind(Date.now() - 1)
      .run();
    assert.equal(
      (await f.worker.dispatchFetch(expiredLink, { redirect: "manual" }))
        .status,
      400,
    );
    assert.equal(await currentEmail(), "replacement@example.com");
  } finally {
    await f.worker.dispose();
  }
});

test("expired resets and failed revocation cannot change a password", async () => {
  const f = await authFixture();
  try {
    const email = "expired-reset@example.com";
    await f.register(email);
    await f.verify(email);
    const cookie = await f.signIn(email);
    const request = async () => {
      await f.db.prepare("DELETE FROM email_throttle").run();
      assert.equal(
        (
          await f.post("request-password-reset", {
            email,
            redirectTo: "http://api/reset-password",
          })
        ).status,
        200,
      );
      return new URLSearchParams(
        new URL((await f.latestMail(email))!).hash.slice(1),
      ).get("token")!;
    };
    const expired = await request();
    await f.db
      .prepare("UPDATE verification SET expires_at = ?")
      .bind(Date.now() - 1)
      .run();
    assert.equal(
      (
        await f.post("reset-password", {
          token: expired,
          newPassword: "a-rejected-password",
        })
      ).status,
      400,
    );
    assert.ok(await (await f.getSession(cookie)).json());
    const token = await request();
    await f.db
      .prepare(
        "CREATE TRIGGER fail_reset_revoke BEFORE DELETE ON session BEGIN SELECT RAISE(ABORT, 'injected revoke failure'); END",
      )
      .run();
    assert.equal(
      (
        await f.post("reset-password", {
          token,
          newPassword: "a-rejected-password",
        })
      ).status,
      500,
    );
    await f.db.prepare("DROP TRIGGER fail_reset_revoke").run();
    assert.ok(await (await f.getSession(cookie)).json());
    assert.equal(
      (
        await f.post("reset-password", {
          token,
          newPassword: "a-rejected-password",
        })
      ).status,
      400,
    );
    assert.ok(await f.signIn(email));
    assert.equal(
      (
        await f.post("sign-in/email", {
          email,
          password: "a-rejected-password",
        })
      ).status,
      401,
    );
    await f.db
      .prepare("UPDATE session SET created_at = ?")
      .bind(Date.now() - 15 * 60_000)
      .run();
    for (const [path, body] of [
      [
        "change-password",
        {
          currentPassword: "a-long-test-password",
          newPassword: "freshness-rejected",
        },
      ],
      ["change-email", { newEmail: "stale@example.com" }],
    ] as const)
      assert.equal((await f.post(path, body, cookie)).status, 403);
  } finally {
    await f.worker.dispose();
  }
});

test("mail failures do not disclose recovery addresses or leave usable unsent resets", async () => {
  const f = await authFixture({ mailFailure: true });
  try {
    await f.register("mail-failure@example.com");
    const known = await f.post("request-password-reset", {
      email: "mail-failure@example.com",
    });
    const unknown = await f.post("request-password-reset", {
      email: "unknown@example.com",
    });
    assert.equal(known.status, 200);
    assert.equal(unknown.status, 200);
    assert.deepEqual(await known.json(), await unknown.json());
    assert.equal(
      await f.db.prepare("SELECT count(*) AS n FROM verification").first("n"),
      0,
    );
    assert.equal(
      await f.db.prepare("SELECT count(*) AS n FROM email_throttle").first("n"),
      0,
    );
  } finally {
    await f.worker.dispose();
  }
});
