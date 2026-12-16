import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { after, before, test } from "node:test";
import { authFixture } from "./auth-fixture.ts";

let fixture: Awaited<ReturnType<typeof authFixture>>;
before(async () => {
  fixture = await authFixture({ clock: true });
});
after(async () => {
  await fixture?.worker.dispose();
});

test("a new identity signs in once with a hashed email code and one personal organization", async () => {
  const email = "otp-new@example.com";
  const sent = await fixture.post("email-otp/send-verification-otp", {
    email,
    type: "sign-in",
  });
  assert.equal(sent.status, 200);
  assert.deepEqual(await sent.json(), { success: true });
  const otp = await fixture.latestMail(email);
  assert.match(otp ?? "", /^\d{6}$/);
  const stored = await fixture.db
    .prepare("SELECT value FROM verification WHERE identifier = ?")
    .bind(`sign-in-otp-${email}`)
    .first<string>("value");
  assert.equal(stored, `${createHash("sha256").update(otp!).digest("hex")}:0`);
  assert.equal(
    await fixture.db
      .prepare("SELECT count(*) AS n FROM user WHERE email = ?")
      .bind(email)
      .first("n"),
    0,
  );

  const response = await fixture.post("sign-in/email-otp", { email, otp });
  assert.equal(response.status, 200, await response.clone().text());
  const user = (
    (await response.json()) as { user: { id: string; emailVerified: boolean } }
  ).user;
  assert.equal(user.emailVerified, true);
  const memberships = await fixture.db
    .prepare("SELECT role FROM member WHERE user_id = ?")
    .bind(user.id)
    .all();
  assert.deepEqual(memberships.results, [{ role: "owner" }]);
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  assert.equal(
    (
      (await (await fixture.getSession(cookie)).json()) as {
        user: { id: string };
      }
    ).user.id,
    user.id,
  );
  assert.equal(
    (await fixture.post("sign-in/email-otp", { email, otp })).status,
    400,
  );
  assert.equal(
    await fixture.db
      .prepare("SELECT count(*) AS n FROM member WHERE user_id = ?")
      .bind(user.id)
      .first("n"),
    1,
  );
});

test("resends are reserved before code rotation and concurrent sends deliver once", async () => {
  const email = "otp-throttle@example.com";
  const responses = await Promise.all([
    fixture.post("email-otp/send-verification-otp", { email, type: "sign-in" }),
    fixture.post("email-otp/send-verification-otp", {
      email: email.toUpperCase(),
      type: "sign-in",
    }),
  ]);
  assert.deepEqual(
    responses.map((response) => response.status).sort(),
    [200, 429],
  );
  const otp = await fixture.latestMail(email);
  assert.equal(
    (
      await fixture.post("email-otp/send-verification-otp", {
        email,
        type: "sign-in",
      })
    ).status,
    429,
  );
  assert.equal(
    await fixture.db
      .prepare("SELECT count(*) AS n FROM test_mail WHERE address = ?")
      .bind(email)
      .first("n"),
    1,
  );
  assert.equal(
    (await fixture.post("sign-in/email-otp", { email, otp })).status,
    200,
  );
});

test("OTP reset, change-email, verification and code-inspection routes cannot bypass existing policies", async () => {
  for (const type of [
    "forget-password",
    "email-verification",
    "change-email",
  ]) {
    assert.equal(
      (
        await fixture.post("email-otp/send-verification-otp", {
          email: `${type}@example.com`,
          type,
        })
      ).status,
      400,
    );
  }
  for (const path of [
    "email-otp/request-password-reset",
    "forget-password/email-otp",
    "email-otp/reset-password",
    "email-otp/verify-email",
    "email-otp/check-verification-otp",
    "email-otp/request-email-change",
    "email-otp/change-email",
  ]) {
    assert.equal(
      (
        await fixture.post(path, {
          email: "otp-new@example.com",
          otp: "123456",
          password: "other-password",
        })
      ).status,
      404,
      path,
    );
  }
  assert.equal(
    (
      await fixture.worker.dispatchFetch(
        "http://api/api/auth/email-otp/get-verification-otp?email=otp-new@example.com&type=sign-in",
      )
    ).status,
    404,
  );
});

test("the resend delay opens at 60 seconds and rotates the previous code", async () => {
  const email = "otp-rotation@example.com";
  assert.equal(
    (
      await fixture.post("email-otp/send-verification-otp", {
        email,
        type: "sign-in",
      })
    ).status,
    200,
  );
  const previous = await fixture.latestMail(email);
  fixture.advanceTime(59_999);
  assert.equal(
    (
      await fixture.post("email-otp/send-verification-otp", {
        email,
        type: "sign-in",
      })
    ).status,
    429,
  );
  fixture.advanceTime(1);
  assert.equal(
    (
      await fixture.post("email-otp/send-verification-otp", {
        email,
        type: "sign-in",
      })
    ).status,
    200,
  );
  const current = await fixture.latestMail(email);
  assert.equal(
    (await fixture.post("sign-in/email-otp", { email, otp: previous })).status,
    400,
  );
  assert.equal(
    (await fixture.post("sign-in/email-otp", { email, otp: current })).status,
    200,
  );
});

test("codes stop working at the five-minute expiry boundary", async () => {
  const emails = ["otp-before-expiry@example.com", "otp-at-expiry@example.com"];
  for (const email of emails) {
    assert.equal(
      (
        await fixture.post("email-otp/send-verification-otp", {
          email,
          type: "sign-in",
        })
      ).status,
      200,
    );
  }
  fixture.advanceTime(299_999);
  assert.equal(
    (
      await fixture.post("sign-in/email-otp", {
        email: emails[0],
        otp: await fixture.latestMail(emails[0]),
      })
    ).status,
    200,
  );
  fixture.advanceTime(1);
  assert.equal(
    (
      await fixture.post("sign-in/email-otp", {
        email: emails[1],
        otp: await fixture.latestMail(emails[1]),
      })
    ).status,
    400,
  );
});

test("three wrong guesses invalidate the code, while two still allow its owner to sign in", async () => {
  for (const attempts of [2, 3]) {
    const email = `otp-attempts-${attempts}@example.com`;
    await fixture.post("email-otp/send-verification-otp", {
      email,
      type: "sign-in",
    });
    const otp = await fixture.latestMail(email);
    const wrong = otp === "000000" ? "111111" : "000000";
    for (let attempt = 0; attempt < attempts; attempt++) {
      assert.equal(
        (await fixture.post("sign-in/email-otp", { email, otp: wrong })).status,
        400,
      );
    }
    assert.equal(
      (await fixture.post("sign-in/email-otp", { email, otp })).status,
      attempts === 2 ? 200 : 403,
    );
  }
});

test("concurrent redemptions create only one session and one personal organization", async () => {
  const email = "otp-concurrent@example.com";
  await fixture.post("email-otp/send-verification-otp", {
    email,
    type: "sign-in",
  });
  const otp = await fixture.latestMail(email);
  const responses = await Promise.all(
    Array.from({ length: 4 }, () =>
      fixture.post("sign-in/email-otp", { email, otp }),
    ),
  );
  assert.deepEqual(
    responses.map((response) => response.status).sort(),
    [200, 400, 400, 400],
  );
  const user = await fixture.db
    .prepare("SELECT id FROM user WHERE email = ?")
    .bind(email)
    .first<string>("id");
  assert.equal(
    await fixture.db
      .prepare("SELECT count(*) AS n FROM session WHERE user_id = ?")
      .bind(user)
      .first("n"),
    1,
  );
  assert.equal(
    await fixture.db
      .prepare("SELECT count(*) AS n FROM member WHERE user_id = ?")
      .bind(user)
      .first("n"),
    1,
  );
});

test("a failed delivery clears only that attempt so the address can retry", async () => {
  const email = "otp-mail-failure@example.com";
  await fixture.db
    .prepare(
      "CREATE TRIGGER fail_otp_mail BEFORE INSERT ON test_mail BEGIN SELECT RAISE(ABORT, 'private-mail-failure'); END",
    )
    .run();
  try {
    const failed = await fixture.post("email-otp/send-verification-otp", {
      email,
      type: "sign-in",
    });
    assert.equal(failed.status, 503);
    assert.doesNotMatch(
      await failed.text(),
      /private-mail-failure|INSERT|test_mail/,
    );
    assert.equal(
      await fixture.db
        .prepare("SELECT count(*) AS n FROM verification WHERE identifier = ?")
        .bind(`sign-in-otp-${email}`)
        .first("n"),
      0,
    );
  } finally {
    await fixture.db.prepare("DROP TRIGGER fail_otp_mail").run();
  }
  assert.equal(
    (
      await fixture.post("email-otp/send-verification-otp", {
        email,
        type: "sign-in",
      })
    ).status,
    200,
  );
});

test("a previously unverified password account loses old credentials and sessions before OTP access", async () => {
  const email = "otp-unverified@example.com";
  assert.equal((await fixture.register(email)).status, 200);
  const userId = await fixture.db
    .prepare("SELECT id FROM user WHERE email = ?")
    .bind(email)
    .first<string>("id");
  assert.ok(userId);
  const token = "isolated-preverification-session";
  const now = Date.now();
  await fixture.db
    .prepare(
      "INSERT INTO session(id, token, user_id, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind("preverification", token, userId, now + 86_400_000, now, now)
    .run();
  const signature = createHmac(
    "sha256",
    "test-only-secret-with-at-least-32-characters",
  )
    .update(token)
    .digest("base64");
  const oldCookie = `tstack-local.session_token=${encodeURIComponent(`${token}.${signature}`)}`;
  assert.equal(
    (
      (await (await fixture.getSession(oldCookie)).json()) as {
        user: { emailVerified: boolean };
      }
    ).user.emailVerified,
    false,
  );
  fixture.advanceTime(60_000);
  assert.equal(
    (
      await fixture.post("email-otp/send-verification-otp", {
        email,
        type: "sign-in",
      })
    ).status,
    200,
  );
  const signedIn = await fixture.post("sign-in/email-otp", {
    email,
    otp: await fixture.latestMail(email),
  });
  assert.equal(signedIn.status, 200, await signedIn.clone().text());
  assert.equal(await (await fixture.getSession(oldCookie)).json(), null);
  assert.equal(
    await fixture.db
      .prepare("SELECT count(*) AS n FROM account WHERE user_id = ?")
      .bind(userId)
      .first("n"),
    0,
  );
  assert.equal(
    (
      await fixture.post("sign-in/email", {
        email,
        password: "a-long-test-password",
      })
    ).status,
    401,
  );
  assert.equal(
    await fixture.db
      .prepare("SELECT count(*) AS n FROM member WHERE user_id = ?")
      .bind(userId)
      .first("n"),
    1,
  );
});

test("verified password and social identities keep their accounts, sessions and memberships", async () => {
  for (const method of ["password", "social"]) {
    const email = `otp-existing-${method}@example.com`;
    await fixture.register(email);
    assert.equal((await fixture.verify(email)).status, 302);
    const oldCookie = await fixture.signIn(email);
    const userId = await fixture.db
      .prepare("SELECT id FROM user WHERE email = ?")
      .bind(email)
      .first<string>("id");
    assert.ok(userId);
    if (method === "social") {
      await fixture.db
        .prepare(
          "UPDATE account SET provider_id = 'google', account_id = ?, password = NULL WHERE user_id = ?",
        )
        .bind(`isolated-google-${userId}`, userId)
        .run();
    }
    const teammate = `teammate-${method}`;
    await fixture.db.batch([
      fixture.db
        .prepare(
          "INSERT INTO user(id, name, email, email_verified, created_at, updated_at) VALUES (?, 'Team owner', ?, 1, ?, ?)",
        )
        .bind(teammate, `${teammate}@example.com`, Date.now(), Date.now()),
      fixture.db
        .prepare(
          "INSERT INTO member(id, user_id, organization_id, role, created_at) VALUES (?, ?, ?, 'member', ?)",
        )
        .bind(`team-${method}`, userId, `personal:${teammate}`, Date.now()),
    ]);
    const accounts = await fixture.db
      .prepare(
        "SELECT id, provider_id, password FROM account WHERE user_id = ?",
      )
      .bind(userId)
      .all();
    const members = await fixture.db
      .prepare("SELECT * FROM member WHERE user_id = ?")
      .bind(userId)
      .all();
    assert.equal(members.results.length, 2);
    fixture.advanceTime(60_000);
    const sent = await fixture.post("email-otp/send-verification-otp", {
      email,
      type: "sign-in",
    });
    assert.equal(sent.status, 200);
    assert.deepEqual(await sent.json(), { success: true });
    assert.equal(
      (
        await fixture.post("sign-in/email-otp", {
          email,
          otp: await fixture.latestMail(email),
        })
      ).status,
      200,
    );
    assert.deepEqual(
      (
        await fixture.db
          .prepare(
            "SELECT id, provider_id, password FROM account WHERE user_id = ?",
          )
          .bind(userId)
          .all()
      ).results,
      accounts.results,
    );
    assert.deepEqual(
      (
        await fixture.db
          .prepare("SELECT * FROM member WHERE user_id = ?")
          .bind(userId)
          .all()
      ).results,
      members.results,
    );
    assert.equal(
      (
        (await (await fixture.getSession(oldCookie)).json()) as {
          user: { id: string };
        }
      ).user.id,
      userId,
    );
    if (method === "password")
      assert.equal(
        (
          await fixture.post("sign-in/email", {
            email,
            password: "a-long-test-password",
          })
        ).status,
        200,
      );
  }
});
