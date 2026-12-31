import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import test from "node:test";

const { bin, version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
);

async function run(entry, args, apiUrl, home, interrupt = false) {
  const env = { ...process.env, HOME: home ?? process.env.HOME };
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
  if (interrupt) child.stdout.once("data", () => child.kill("SIGINT"));
  child.stderr.setEncoding("utf8").on("data", (data) => (stderr += data));
  const [status] = await once(child, "close");
  return { status, stdout, stderr };
}

for (const [mode, entry] of [
  ["source", ["--import", "tsx", "src/index.ts"]],
  ["compiled", [bin["tstack"]]],
]) {
  test(`${mode} device login, identity and local logout`, async (t) => {
    const home = await mkdtemp(join(tmpdir(), "cli-"));
    t.after(() => rm(home, { recursive: true, force: true }));
    const directory = join(home, ".tstack");
    await mkdir(directory);
    const foreign = join(directory, "auth.json");
    await writeFile(foreign, "other application");
    let outcome = "authorization_pending";
    let rotated = false;
    const server = createServer(async (req, res) => {
      res.setHeader("content-type", "application/json");
      if (req.url === "/api/auth/device/code") {
        let body = "";
        for await (const chunk of req) body += chunk;
        assert.deepEqual(JSON.parse(body), { client_id: "cli" });
        return res.end(
          JSON.stringify({
            user_code: "ABCD2345",
            verification_uri: "https://web.example/device",
            device_code: "hidden-device",
            interval: 1,
            expires_in: 10,
          }),
        );
      }
      if (req.url === "/api/auth/oauth2/token") {
        let body = "";
        for await (const chunk of req) body += chunk;
        const form = new URLSearchParams(body);
        assert.equal(form.get("client_id"), "cli");
        if (form.get("grant_type") === "refresh_token") {
          assert.equal(form.get("refresh_token"), "hidden-refresh");
          rotated = true;
        } else assert.equal(form.get("device_code"), "hidden-device");
        if (outcome) {
          res.statusCode = 400;
          res.end(
            JSON.stringify({
              error: outcome,
              error_description: "hidden-detail",
            }),
          );
          if (outcome === "authorization_pending") outcome = "";
          return;
        }
        return res.end(
          JSON.stringify({
            access_token: rotated ? "hidden-new" : "hidden-access",
            refresh_token: rotated ? "hidden-2" : "hidden-refresh",
            expires_in: rotated ? 300 : 1,
          }),
        );
      }
      assert.equal(req.url, "/account");
      assert.equal(req.headers.authorization, "Bearer hidden-new");
      res.end(JSON.stringify({ id: "1", email: "user@example.com" }));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const auth = async (command, interrupt = false) => {
      const result = await run(
        entry,
        ["auth", command],
        `http://127.0.0.1:${server.address().port}`,
        home,
        interrupt,
      );
      assert.doesNotMatch(result.stdout + result.stderr, /hidden-/);
      return result;
    };
    const login = await auth("login");
    assert.equal(login.status, 0, login.stderr);
    assert.equal(readFileSync(foreign, "utf8"), "other application");
    assert.match(login.stdout, /https:\/\/web.example\/device/);
    assert.match(login.stdout, /ABCD2345/);
    assert.equal(
      JSON.parse((await auth("whoami")).stdout).email,
      "user@example.com",
    );
    assert.ok(rotated);
    assert.equal((await auth("whoami")).status, 0);
    assert.equal((await auth("logout")).status, 0);
    assert.equal((await auth("whoami")).status, 1);
    assert.equal(readFileSync(foreign, "utf8"), "other application");
    for (outcome of ["access_denied", "expired_token", "interrupt"]) {
      assert.notEqual((await auth("login", outcome === "interrupt")).status, 0);
      assert.equal((await auth("whoami")).status, 1);
    }
    const collision = join(directory, "cli-auth.json");
    const other = JSON.stringify({
      owner: "another-client",
      api: `http://127.0.0.1:${server.address().port}`,
      access: "hidden-new",
      refresh: "hidden-refresh",
      expires: Date.now() + 60000,
    });
    await writeFile(collision, other);
    for (const action of ["logout", "login", "whoami"]) {
      assert.equal((await auth(action)).status, 1);
      assert.equal(readFileSync(collision, "utf8"), other);
    }
  });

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
