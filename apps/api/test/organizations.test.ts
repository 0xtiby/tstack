import assert from "node:assert/strict";
import { test } from "node:test";
import { authFixture } from "./auth-fixture.ts";

test("native organization creation atomically creates its sole owner", async () => {
  const f = await authFixture();
  try {
    await f.register("owner@example.com");
    assert.equal((await f.verify("owner@example.com")).status, 302);
    const cookie = await f.signIn("owner@example.com");
    const response = await f.post(
      "organization/create",
      {
        name: "Research",
        slug: "research",
        keepCurrentActiveOrganization: true,
      },
      cookie,
    );
    assert.equal(response.status, 200, await response.clone().text());
    const org = (await response.json()) as {
      id: string;
      members: { userId: string; role: string }[];
    };
    assert.equal(org.members.length, 1);
    assert.equal(org.members[0].role, "owner");
    assert.equal(
      await f.db
        .prepare("SELECT owner_user_id FROM organization WHERE id = ?")
        .bind(org.id)
        .first("owner_user_id"),
      org.members[0].userId,
    );
    assert.equal(
      await f.db
        .prepare("SELECT count(*) AS n FROM member WHERE organization_id = ?")
        .bind(org.id)
        .first("n"),
      1,
    );
  } finally {
    await f.worker.dispose();
  }
});

test("D1 keeps exactly one canonical owner through direct writes and ownership changes", async () => {
  const f = await authFixture();
  try {
    for (const id of ["alice", "bob"])
      await f.db
        .prepare(
          "INSERT INTO user(id,name,email,email_verified,created_at,updated_at) VALUES (?,?,?,1,1,1)",
        )
        .bind(id, id, `${id}@example.com`)
        .run();
    const org = "personal:alice";
    await assert.rejects(
      f.db
        .prepare("DELETE FROM member WHERE organization_id = ?")
        .bind(org)
        .run(),
      /owner/,
    );
    await assert.rejects(
      f.db
        .prepare("UPDATE member SET role = 'admin' WHERE organization_id = ?")
        .bind(org)
        .run(),
      /owner/,
    );
    await assert.rejects(
      f.db
        .prepare("INSERT INTO member VALUES ('second', 'bob', ?, 'owner', 1)")
        .bind(org)
        .run(),
      /owner/,
    );
    await assert.rejects(
      f.db
        .prepare(
          "INSERT INTO member VALUES ('bad-role', 'bob', ?, 'admin,owner', 1)",
        )
        .bind(org)
        .run(),
      /CHECK/,
    );
    await f.db
      .prepare(
        "INSERT INTO member VALUES ('bob-member', 'bob', ?, 'member', 1)",
      )
      .bind(org)
      .run();
    await assert.rejects(
      f.db
        .prepare(
          "INSERT OR REPLACE INTO member SELECT id, 'bob', organization_id, 'member', created_at FROM member WHERE organization_id = ? AND role = 'owner'",
        )
        .bind(org)
        .run(),
      /owner/,
    );
    await assert.rejects(
      f.db
        .prepare(
          "UPDATE OR REPLACE member SET id = (SELECT id FROM member WHERE organization_id = ? AND role = 'owner') WHERE id = 'bob-member'",
        )
        .bind(org)
        .run(),
      /owner/,
    );
    await f.db
      .prepare("UPDATE organization SET owner_user_id = 'bob' WHERE id = ?")
      .bind(org)
      .run();
    assert.deepEqual(
      (
        await f.db
          .prepare(
            "SELECT user_id,role FROM member WHERE organization_id = ? ORDER BY user_id",
          )
          .bind(org)
          .all()
      ).results,
      [
        { user_id: "alice", role: "admin" },
        { user_id: "bob", role: "owner" },
      ],
    );
    await assert.rejects(
      f.db
        .prepare("UPDATE organization SET owner_user_id = NULL WHERE id = ?")
        .bind(org)
        .run(),
      /owner/,
    );
    await assert.rejects(
      f.db
        .prepare(
          "UPDATE organization SET owner_user_id = 'nobody' WHERE id = ?",
        )
        .bind(org)
        .run(),
    );
    await f.migrate();
    assert.equal(
      await f.db
        .prepare("SELECT count(*) AS n FROM identity_provision")
        .first("n"),
      2,
    );
  } finally {
    await f.worker.dispose();
  }
});

test("concurrent native creates keep dispatch owners isolated and a member failure leaves no orphan", async () => {
  const f = await authFixture({ organizationContextProbe: true });
  try {
    const users = await Promise.all(
      ["alice", "bob"].map(async (name) => {
        const email = `${name}@example.com`;
        await f.register(email);
        await f.verify(email);
        return {
          cookie: await f.signIn(email),
          id: await f.db
            .prepare("SELECT id FROM user WHERE email = ?")
            .bind(email)
            .first<string>("id"),
        };
      }),
    );
    await Promise.all(
      Array.from({ length: 8 }, async (_, i) => {
        const user = users[i % 2]!;
        const response = await f.post(
          "organization/create",
          {
            name: `Org ${i}`,
            slug: `org-${i}`,
            keepCurrentActiveOrganization: true,
          },
          user.cookie,
        );
        assert.equal(response.status, 200, await response.clone().text());
        const data = (await response.json()) as {
          id: string;
          members: { userId: string }[];
        };
        assert.equal(data.members[0].userId, user.id);
        assert.equal(
          await f.db
            .prepare("SELECT owner_user_id FROM organization WHERE id = ?")
            .bind(data.id)
            .first("owner_user_id"),
          user.id,
        );
      }),
    );
    await f.db
      .prepare(
        `CREATE TRIGGER test_reject_owner BEFORE INSERT ON member
      WHEN EXISTS(SELECT 1 FROM organization WHERE id = NEW.organization_id AND name = 'Broken')
      BEGIN SELECT RAISE(ABORT, 'isolated_failure'); END`,
      )
      .run();
    assert.equal(
      (
        await f.post(
          "organization/create",
          { name: "Broken", slug: "broken" },
          users[0]!.cookie,
        )
      ).status,
      500,
    );
    assert.equal(
      await f.db
        .prepare("SELECT count(*) AS n FROM organization WHERE slug = 'broken'")
        .first("n"),
      0,
    );
    assert.equal(
      await f.db
        .prepare(
          "SELECT count(*) AS n FROM organization o WHERE (SELECT count(*) FROM member m WHERE m.organization_id = o.id AND m.role = 'owner' AND m.user_id = o.owner_user_id) != 1",
        )
        .first("n"),
      0,
    );
    assert.equal(
      (
        await f.post(
          "organization/update",
          {
            organizationId: `personal:${users[1]!.id}`,
            data: { name: "After dispatch" },
          },
          users[1]!.cookie,
        )
      ).status,
      200,
    );
    assert.ok(
      Number(
        await f.db
          .prepare("SELECT count(*) AS n FROM test_organization_context_probe")
          .first("n"),
      ) >= 10,
    );
    assert.equal(
      await f.db
        .prepare(
          "SELECT count(*) AS n FROM organization WHERE name = 'Escaped'",
        )
        .first("n"),
      0,
    );
  } finally {
    await f.worker.dispose();
  }
});

test("a populated BIT-23 database upgrades without reprovisioning personal organizations", async () => {
  const f = await authFixture({
    migrationThrough: "20261216150621_identity-provision",
  });
  try {
    await f.db
      .prepare(
        "INSERT INTO user(id,name,email,email_verified,created_at,updated_at) VALUES ('existing','Before','existing@example.com',1,1,1)",
      )
      .run();
    const member = await f.db
      .prepare(
        "SELECT * FROM member WHERE organization_id = 'personal:existing'",
      )
      .first();
    assert.ok(member);
    await f.migrate();
    await f.migrate();
    assert.deepEqual(
      await f.db
        .prepare(
          "SELECT * FROM member WHERE organization_id = 'personal:existing'",
        )
        .first(),
      member,
    );
    assert.equal(
      await f.db
        .prepare(
          "SELECT owner_user_id FROM organization WHERE id = 'personal:existing'",
        )
        .first("owner_user_id"),
      "existing",
    );
    await f.db
      .prepare("UPDATE user SET email_verified = 0 WHERE id = 'existing'")
      .run();
    await f.db
      .prepare("UPDATE user SET email_verified = 1 WHERE id = 'existing'")
      .run();
    assert.equal(
      await f.db
        .prepare("SELECT count(*) AS n FROM identity_provision")
        .first("n"),
      1,
    );
    assert.equal(
      await f.db.prepare("SELECT count(*) AS n FROM organization").first("n"),
      1,
    );
  } finally {
    await f.worker.dispose();
  }
});

test("native organization reads and renames require explicit membership, with Owner or Admin settings rights", async () => {
  const f = await authFixture();
  try {
    const cookies: string[] = [];
    const ids: string[] = [];
    for (const email of [
      "owner@example.com",
      "member@example.com",
      "outsider@example.com",
    ]) {
      await f.register(email);
      await f.verify(email);
      cookies.push(await f.signIn(email));
      ids.push(
        (await f.db
          .prepare("SELECT id FROM user WHERE email = ?")
          .bind(email)
          .first<string>("id"))!,
      );
    }
    const org = `personal:${ids[0]}`;
    await f.db
      .prepare("INSERT INTO member VALUES ('ordinary', ?, ?, 'member', 1)")
      .bind(ids[1], org)
      .run();
    const get = (path: string, cookie = cookies[0]) =>
      f.worker.dispatchFetch(`http://api/api/auth/organization/${path}`, {
        headers: { Cookie: cookie },
      });
    assert.equal(
      (
        await f.post(
          "organization/set-active",
          { organizationId: org },
          cookies[0],
        )
      ).status,
      200,
    );
    assert.equal((await get("get-full-organization")).status, 400);
    assert.equal(
      (
        await f.post(
          "organization/update",
          { data: { name: "Implicit" } },
          cookies[0],
        )
      ).status,
      400,
    );
    assert.equal(
      (await get(`get-full-organization?organizationId=${org}`, cookies[2]))
        .status,
      403,
    );
    assert.equal(
      (
        await f.post(
          "organization/update",
          { organizationId: org, data: { name: "Denied" } },
          cookies[1],
        )
      ).status,
      403,
    );
    assert.equal(
      await f.db
        .prepare("SELECT name FROM organization WHERE id = ?")
        .bind(org)
        .first("name"),
      "owner",
    );
    await f.db
      .prepare("UPDATE member SET role = 'admin' WHERE id = 'ordinary'")
      .run();
    assert.equal(
      (
        await f.post(
          "organization/update",
          { organizationId: org, data: { name: "Renamed" } },
          cookies[1],
        )
      ).status,
      200,
    );
    assert.equal(
      await f.db
        .prepare("SELECT name FROM organization WHERE id = ?")
        .bind(org)
        .first("name"),
      "Renamed",
    );
    await f.db.prepare("DELETE FROM member WHERE id = 'ordinary'").run();
    assert.equal(
      (await get(`get-full-organization?organizationId=${org}`, cookies[1]))
        .status,
      403,
    );
    assert.notEqual(
      (
        await f.post(
          "organization/update",
          { organizationId: org, data: { name: "Stale" } },
          cookies[1],
        )
      ).status,
      200,
    );
    assert.equal(
      await f.db
        .prepare("SELECT name FROM organization WHERE id = ?")
        .bind(org)
        .first("name"),
      "Renamed",
    );
    for (const path of [
      "invite-member",
      "update-member-role",
      "remove-member",
      "leave",
      "delete",
    ]) {
      assert.equal(
        (
          await f.post(
            `organization/${path}`,
            { organizationId: org, role: "owner", memberId: "ordinary" },
            cookies[0],
          )
        ).status,
        403,
        path,
      );
    }
    const schema = (await (
      await f.worker.dispatchFetch(
        "http://api/api/auth/open-api/generate-schema",
      )
    ).json()) as { paths: Record<string, Record<string, unknown>> };
    const open = [
      "list",
      "configuration",
      "create",
      "update",
      "get-organization",
      "get-full-organization",
      "set-active",
    ];
    for (const [path, methods] of Object.entries(schema.paths)) {
      if (
        !path.startsWith("/organization/") ||
        open.includes(path.slice("/organization/".length))
      )
        continue;
      for (const method of Object.keys(methods).filter(
        (method) => method === "get" || method === "post",
      )) {
        const response =
          method === "get"
            ? await get(
                `${path.slice("/organization/".length)}?organizationId=${org}`,
              )
            : await f.post(path.slice(1), { organizationId: org }, cookies[0]);
        assert.ok(
          [403, 404].includes(response.status),
          `${method} ${path} must stay closed; received ${response.status}`,
        );
      }
    }
    assert.deepEqual(
      await (await f.worker.dispatchFetch("http://api/health")).json(),
      { status: "ok" },
    );
  } finally {
    await f.worker.dispose();
  }
});

test("a membership loss between native authorization and the D1 write denies rename unchanged", async () => {
  const f = await authFixture({ organizationWriteRace: true });
  try {
    await f.register("admin@example.com");
    await f.verify("admin@example.com");
    const cookie = await f.signIn("admin@example.com");
    const id = await f.db
      .prepare("SELECT id FROM user WHERE email = 'admin@example.com'")
      .first<string>("id");
    await f.db
      .prepare(
        "INSERT INTO user(id,name,email,email_verified,created_at,updated_at) VALUES ('owner','Before','owner@example.com',1,1,1)",
      )
      .run();
    await f.db
      .prepare(
        "INSERT INTO member VALUES ('stale-admin', ?, 'personal:owner', 'admin', 1)",
      )
      .bind(id)
      .run();
    await f.db
      .prepare("INSERT INTO test_organization_revoke VALUES ('stale-admin')")
      .run();
    const response = await f.post(
      "organization/update",
      { organizationId: "personal:owner", data: { name: "After" } },
      cookie,
    );
    assert.equal(response.status, 403, await response.clone().text());
    assert.equal(
      await f.db
        .prepare("SELECT count(*) AS n FROM member WHERE id = 'stale-admin'")
        .first("n"),
      0,
    );
    assert.equal(
      await f.db
        .prepare("SELECT name FROM organization WHERE id = 'personal:owner'")
        .first("name"),
      "Before",
    );
  } finally {
    await f.worker.dispose();
  }
});

test("individual API mode selects only the personal organization and rejects collaboration", async () => {
  const f = await authFixture({ organizationMode: "individual" });
  try {
    await f.register("solo@example.com");
    await f.verify("solo@example.com");
    const cookie = await f.signIn("solo@example.com");
    const id = await f.db
      .prepare("SELECT id FROM user WHERE email = 'solo@example.com'")
      .first<string>("id");
    const org = `personal:${id}`;
    await f.db
      .prepare(
        "INSERT INTO user(id,name,email,email_verified,created_at,updated_at) VALUES ('other','Other','other@example.com',1,1,1)",
      )
      .run();
    await f.db
      .prepare(
        "INSERT INTO member VALUES ('shared', ?, 'personal:other', 'member', 1)",
      )
      .bind(id)
      .run();
    const get = (path: string) =>
      f.worker.dispatchFetch(`http://api/api/auth/organization/${path}`, {
        headers: { Cookie: cookie },
      });
    assert.equal(
      (await f.post("organization/create", { name: "No", slug: "no" }, cookie))
        .status,
      403,
    );
    assert.deepEqual(await (await get("configuration")).json(), {
      collaborationEnabled: false,
    });
    assert.deepEqual(
      ((await (await get("list")).json()) as { id: string }[]).map(
        (value) => value.id,
      ),
      [org],
    );
    assert.equal(
      (await get(`get-full-organization?organizationId=${org}`)).status,
      200,
    );
    assert.equal(
      (await get("get-full-organization?organizationId=personal:other")).status,
      403,
    );
    assert.equal(
      (
        await f.post(
          "organization/update",
          { organizationId: org, data: { name: "My space" } },
          cookie,
        )
      ).status,
      200,
    );
    for (const path of [
      "set-active",
      "invite-member",
      "update-member-role",
      "remove-member",
      "delete",
    ]) {
      assert.equal(
        (await f.post(`organization/${path}`, { organizationId: org }, cookie))
          .status,
        403,
        path,
      );
    }
    assert.equal(
      await f.db
        .prepare(
          "SELECT count(*) AS n FROM identity_provision WHERE user_id = ?",
        )
        .bind(id)
        .first("n"),
      1,
    );
  } finally {
    await f.worker.dispose();
  }
});
