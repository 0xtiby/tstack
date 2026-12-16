import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Miniflare } from "miniflare";
import { build } from "../scripts/build.ts";
import { compatibility } from "../src/worker-config.ts";

test("auth export is reproducible without credentials and ignores ambient secrets", async () => {
  const committed = await readFile("generated/auth-openapi.json", "utf8");
  for (const ambient of [
    {},
    {
      BETTER_AUTH_SECRET: "ambient-secret-must-not-be-exported",
      BETTER_AUTH_URL: "https://private-provider.example.invalid",
      GOOGLE_CLIENT_SECRET: "ambient-provider-secret-must-not-be-exported",
      NODE_ENV: "production",
    },
  ]) {
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/auth-openapi.ts"],
      {
        env: { PATH: process.env.PATH, ...ambient },
        stdio: "pipe",
      },
    );
    const json = await readFile("generated/auth-openapi.json", "utf8");
    assert.equal(
      json,
      committed,
      "regenerate the auth contract after configuration changes",
    );
    assert.doesNotMatch(json, /ambient-|private-provider|test-utils|test_mail/);
    const auth = JSON.parse(json);
    assert.deepEqual(auth.servers, [
      { url: "https://auth.example.invalid/api/auth" },
    ]);
    assert.ok(auth.paths["/sign-in/email"].post);
  }
});

test("the bundled Worker exposes auth documentation separately from Effect", async () => {
  await build("src/worker.ts", "dist/auth-openapi");
  const secret = "local-openapi-marker-never-include-in-schema";
  const worker = new Miniflare({
    workers: [
      {
        config: {
          name: "auth-openapi",
          compatibilityDate: compatibility.date,
          compatibilityFlags: compatibility.flags,
          env: {
            IDENTITY_DB: { type: "d1", id: "auth-openapi" },
            EMAIL: { type: "send-email" },
            BETTER_AUTH_URL: { type: "text", value: "http://api" },
            BETTER_AUTH_SECRET: { type: "text", value: secret },
          },
          manifest: {
            mainModule: "worker.js",
            modules: {
              "worker.js": {
                type: "esm",
                contents: await readFile("dist/auth-openapi/worker.js", "utf8"),
              },
            },
          },
        },
      },
    ],
  });
  try {
    const response = await worker.dispatchFetch(
      "http://api/api/auth/open-api/generate-schema",
    );
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("content-type") ?? "",
      /application\/json/,
    );
    const json = await response.text();
    assert.ok(!json.includes(secret));
    const auth = JSON.parse(json);
    assert.ok(auth.paths["/sign-up/email"].post);
    assert.ok(auth.paths["/sign-in/email"].post);
    assert.ok(auth.paths["/get-session"].get);
    assert.ok(auth.paths["/sign-out"].post);
    assert.equal(auth.paths["/health"], undefined);
    assert.ok(
      !Object.keys(auth.paths).some((path) =>
        /test|fixture|capture/.test(path),
      ),
    );
    assert.deepEqual(auth.servers, [{ url: "http://api/api/auth" }]);
    const exported = JSON.parse(
      await readFile("generated/auth-openapi.json", "utf8"),
    );
    assert.deepEqual({ ...auth, servers: exported.servers }, exported);

    const reference = await worker.dispatchFetch(
      "http://api/api/auth/reference",
    );
    assert.equal(reference.status, 200);
    assert.match(reference.headers.get("content-type") ?? "", /text\/html/);
    const html = await reference.text();
    assert.ok(!html.includes(secret));
    const embedded = html.match(
      /id="api-reference"\s+type="application\/json">([\s\S]*?)<\/script>/,
    );
    assert.ok(embedded);
    assert.deepEqual(JSON.parse(embedded[1]), auth);

    const effect = await (
      await worker.dispatchFetch("http://api/openapi.json")
    ).json();
    assert.deepEqual(Object.keys((effect as { paths: object }).paths), [
      "/health",
    ]);
    assert.deepEqual(
      await (await worker.dispatchFetch("http://api/health")).json(),
      { status: "ok" },
    );
    for (const path of ["/api/auth/test-utils", "/api/auth/test-mail"]) {
      assert.equal(
        (await worker.dispatchFetch(`http://api${path}`)).status,
        404,
      );
    }
  } finally {
    await worker.dispose();
  }
});
