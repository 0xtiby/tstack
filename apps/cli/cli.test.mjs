import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import test from "node:test";

const { bin, version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
);

async function run(entry, args, apiUrl) {
  const env = { ...process.env };
  delete env.TSTACK_API_URL;
  if (apiUrl !== undefined) env.TSTACK_API_URL = apiUrl;
  const child = spawn(process.execPath, [...entry, ...args], {
    cwd: import.meta.dirname,
    env,
    timeout: 10_000,
  });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (data) => (stdout += data));
  child.stderr.setEncoding("utf8").on("data", (data) => (stderr += data));
  const [status] = await once(child, "close");
  return { status, stdout, stderr };
}

for (const [mode, entry] of [
  ["source", ["--import", "tsx", "src/index.ts"]],
  ["compiled", [bin.tstack]],
]) {
  test(`${mode} executable prints help`, async () => {
    const result = await run(entry, ["--help"]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Usage: tstack/);
    assert.match(result.stdout, /--version/);
    assert.match(result.stdout, /--help/);
    assert.equal(result.stderr, "");
  });

  test(`${mode} executable prints the package version`, async () => {
    const result = await run(entry, ["--version"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), version);
    assert.equal(result.stderr, "");
  });

  for (const argument of ["--unknown-option", "unknown-command"]) {
    test(`${mode} executable rejects ${argument}`, async () => {
      const result = await run(entry, [argument]);
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /error:/);
      assert.ok(result.stderr.includes(argument), result.stderr);
    });
  }

  test(`${mode} health prints the API JSON`, async (t) => {
    const payload = { status: "ok", fixture: "cli-health" };
    const server = createServer((request, response) => {
      assert.equal(request.method, "GET");
      assert.equal(request.url, "/api/health");
      assert.equal(request.headers.authorization, undefined);
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify(payload));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));

    const result = await run(
      entry,
      ["health"],
      `http://127.0.0.1:${server.address().port}/api/`,
    );
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), payload);
    assert.equal(result.stderr, "");
  });

  for (const apiUrl of [
    undefined,
    "",
    "not-a-url",
    "file:///private",
    "https://api.test/?token=private",
  ]) {
    test(`${mode} health rejects missing or invalid configuration: ${apiUrl}`, async () => {
      const result = await run(entry, ["health"], apiUrl);
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /error:.*TSTACK_API_URL.*HTTP\(S\)/);
      assert.doesNotMatch(result.stderr, /private|at health|ERR_/);
    });
  }

  test(`${mode} help and version ignore invalid API configuration`, async () => {
    for (const args of [["--help"], ["--version"], ["health", "--help"]]) {
      const result = await run(entry, args, "invalid");
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stderr, "");
    }
  });

  for (const failure of ["http", "network", "json"]) {
    test(`${mode} health reports a safe ${failure} error`, async (t) => {
      const server = createServer((request, response) => {
        if (failure === "network") {
          request.socket.destroy();
          return;
        }
        response.writeHead(failure === "http" ? 503 : 200, {
          "Content-Type": "application/json",
        });
        response.end(
          failure === "http"
            ? JSON.stringify({ message: "private upstream detail" })
            : "private invalid JSON",
        );
      });
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      t.after(() => new Promise((resolve) => server.close(resolve)));

      const result = await run(
        entry,
        ["health"],
        `http://127.0.0.1:${server.address().port}`,
      );
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /error:.*health.*(Check|check)/);
      if (failure === "http") assert.match(result.stderr, /HTTP 503/);
      assert.doesNotMatch(result.stderr, /private|127\.0\.0\.1|at health|ERR_/);
    });
  }
}
