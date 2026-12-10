import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const { bin, version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
);

function run(entry, args) {
  const result = spawnSync(process.execPath, [...entry, ...args], {
    cwd: import.meta.dirname,
    encoding: "utf8",
    timeout: 10_000,
  });
  assert.ifError(result.error);
  return result;
}

for (const [mode, entry] of [
  ["source", ["--import", "tsx", "src/index.ts"]],
  ["compiled", [bin.tstack]],
]) {
  test(`${mode} executable prints help`, () => {
    const result = run(entry, ["--help"]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Usage: tstack/);
    assert.match(result.stdout, /--version/);
    assert.match(result.stdout, /--help/);
    assert.equal(result.stderr, "");
  });

  test(`${mode} executable prints the package version`, () => {
    const result = run(entry, ["--version"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), version);
    assert.equal(result.stderr, "");
  });

  for (const argument of ["--unknown-option", "unknown-command"]) {
    test(`${mode} executable rejects ${argument}`, () => {
      const result = run(entry, [argument]);
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /error:/);
      assert.ok(result.stderr.includes(argument), result.stderr);
    });
  }
}
