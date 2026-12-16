import assert from "node:assert/strict";
import { test } from "node:test";
import { authFixture } from "./auth-fixture.ts";

test("device revocation is user-scoped, immediate and leaves unaffected sessions active", async () => {
  const f = await authFixture();
  try {
    for (const email of ["devices@example.com", "other@example.com"]) {
      await f.register(email);
      await f.verify(email);
    }
    const first = await f.signIn("devices@example.com");
    const second = await f.signIn("devices@example.com");
    const third = await f.signIn("devices@example.com");
    const other = await f.signIn("other@example.com");
    const read = async (cookie: string) =>
      (await (await f.getSession(cookie)).json()) as {
        session: { id: string; token: string; userId: string };
      } | null;
    const current = (await read(first))!.session;
    const target = (await read(second))!.session;
    const outsider = (await read(other))!.session;
    const listed = await f.worker.dispatchFetch(
      "http://api/api/auth/list-sessions",
      { headers: { Cookie: first } },
    );
    const devices = (await listed.json()) as { id: string; userId: string }[];
    assert.equal(devices.length, 3);
    assert.ok(devices.every((d) => d.userId === current.userId));
    await f.post("revoke-session", { token: outsider.token }, first);
    assert.ok(await read(other));
    assert.equal(
      (await f.post("revoke-session", { token: target.token }, first)).status,
      200,
    );
    assert.equal(await read(second), null);
    assert.ok(await read(third));
    assert.equal(
      (await f.post("revoke-other-sessions", {}, first)).status,
      200,
    );
    assert.equal(await read(third), null);
    assert.ok(await read(first));
    assert.ok(await read(other));
    await f.db
      .prepare("UPDATE session SET expires_at = ? WHERE id = ?")
      .bind(Date.now() - 1, current.id)
      .run();
    assert.equal(await read(first), null);
    assert.equal(
      (
        await f.worker.dispatchFetch("http://api/api/auth/list-sessions", {
          headers: { Cookie: first },
        })
      ).status,
      401,
    );
  } finally {
    await f.worker.dispose();
  }
});

test("renewal extends 30-day expiry without making an old session fresh for password changes", async () => {
  const f = await authFixture({ clock: true });
  try {
    await f.register("freshness@example.com");
    await f.verify("freshness@example.com");
    const cookie = await f.signIn("freshness@example.com");
    const session = (
      (await (await f.getSession(cookie)).json()) as {
        session: { id: string; createdAt: string; expiresAt: string };
      }
    ).session;
    assert.ok(
      Math.abs(
        new Date(session.expiresAt).getTime() -
          new Date(session.createdAt).getTime() -
          30 * 86400000,
      ) < 1000,
    );
    const created = new Date(session.createdAt).getTime();
    f.advanceTime(86400000 - 1);
    const notYetDue = await f.getSession(cookie);
    assert.equal(
      notYetDue.headers
        .getSetCookie()
        .some((value) => value.includes(".session_token=")),
      false,
    );
    assert.equal(
      ((await notYetDue.json()) as { session: { expiresAt: string } }).session
        .expiresAt,
      session.expiresAt,
    );
    f.advanceTime(1);
    const renewed = await f.getSession(cookie);
    assert.ok(
      renewed.headers
        .getSetCookie()
        .some(
          (value) =>
            value.includes("HttpOnly") && value.includes("SameSite=Lax"),
        ),
    );
    const after = (
      (await renewed.json()) as {
        session: { createdAt: string; expiresAt: string };
      }
    ).session;
    assert.equal(new Date(after.createdAt).getTime(), created);
    assert.equal(new Date(after.expiresAt).getTime(), created + 31 * 86400000);
    const change = () =>
      f.post(
        "change-password",
        {
          currentPassword: "a-long-test-password",
          newPassword: "changed-password-value",
        },
        cookie,
      );
    assert.equal((await change()).status, 403);
    await f.db
      .prepare("UPDATE session SET created_at=? WHERE id=?")
      .bind(created + 86400000 - 900000, session.id)
      .run();
    assert.equal((await change()).status, 403);
    await f.db
      .prepare("UPDATE session SET created_at=? WHERE id=?")
      .bind(created + 86400000 - 899999, session.id)
      .run();
    assert.equal((await change()).status, 200);
    assert.equal(
      (
        await f.post("sign-in/email", {
          email: "freshness@example.com",
          password: "a-long-test-password",
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await f.post("sign-in/email", {
          email: "freshness@example.com",
          password: "changed-password-value",
        })
      ).status,
      200,
    );
  } finally {
    await f.worker.dispose();
  }
});
