import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const parent = mkdtempSync(join(tmpdir(), "init-"));
const cwd = join(parent, "my-project");
const read = (path) => readFileSync(join(cwd, path), "utf8");
try {
  execFileSync(
    process.execPath,
    [join(import.meta.dirname, "tstack.mjs"), "init", "my-project"],
    { cwd: parent },
  );
  function scan(directory) {
    for (const entry of readdirSync(directory, {
      recursive: true,
      withFileTypes: true,
    })) {
      const path = join(entry.parentPath, entry.name);
      assert.ok(!entry.isSymbolicLink(), path);
      assert.doesNotMatch(entry.name, /tstack/i);
      if (entry.isFile())
        assert.ok(!/tstack/i.test(readFileSync(path, "latin1")), path);
    }
  }
  scan(cwd);
  assert.equal(
    JSON.parse(read("packages/sdk/package.json")).name,
    "@my-project/sdk",
  );
  assert.equal(
    JSON.parse(read("apps/cli/package.json")).bin["my-project"],
    "dist/index.js",
  );
  assert.match(read("apps/cli/src/auth.ts"), /MY_PROJECT_API_URL/);
  assert.match(read("apps/cli/src/auth.ts"), /"\.my-project"/);
  assert.match(read("apps/api/src/mcp.service.ts"), /@my-project\/mcp/);
  const manifest = JSON.parse(read("package.json"));
  assert.equal(manifest.name, "my-project");
  assert.equal(manifest.displayName, "My Project");
  assert.equal(manifest.bin, undefined);
  assert.equal(manifest.scheme, "my-project-mobile");
  assert.match(
    read("packages/emails/src/generated/sign-in.ts"),
    /sign in to My Project/,
  );
  manifest.displayName = "Studio 123456 & Sons";
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  for (const command of [
    "install --frozen-lockfile",
    "sdk:generate",
    "lint",
    "typecheck",
    "test",
    "build",
  ]) {
    execFileSync("pnpm", command.split(" "), {
      cwd,
      stdio: "inherit",
      env: { ...process.env, TURBO_CONCURRENCY: "1" },
    });
  }
  const config = JSON.parse(
    execFileSync(
      "pnpm",
      ["--filter", "@my-project/app", "exec", "expo", "config", "--json"],
      { cwd },
    ),
  );
  assert.equal(config.name, manifest.displayName);
  assert.equal(config.slug, "my-project-mobile");
  assert.equal(config.scheme, "my-project-mobile");
  for (const directory of [
    "packages/emails/src/generated",
    "apps/api/generated",
    "packages/sdk/src/generated",
    "apps/cli/dist",
  ]) {
    scan(join(cwd, directory));
  }
  assert.match(
    read("packages/emails/src/generated/sign-in.ts"),
    /sign in to Studio 123456 &amp; Sons/,
  );
} finally {
  rmSync(parent, { recursive: true, force: true });
}
