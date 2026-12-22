import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";

const require = createRequire(import.meta.url);

for (const [fixture, diagnostic] of [
  ["floating-effect", "floatingEffect"],
  ["return-effect-in-gen", "returnEffectInGen"],
  ["valid", undefined],
] as const) {
  test(`patched tsc: ${diagnostic ?? "valid control"}`, async (context) => {
    const scratch = resolve("../../.amp/in/orb-backup");
    await mkdir(scratch, { recursive: true });
    const directory = await mkdtemp(`${scratch}/api-diagnostics-`);
    const config = `${directory}/tsconfig.json`;
    try {
      await writeFile(
        config,
        JSON.stringify({
          extends: resolve("tsconfig.json"),
          compilerOptions: { typeRoots: [resolve("node_modules")] },
          include: [resolve(`test/fixtures/diagnostics/${fixture}.ts`)],
        }),
      );
      const result = spawnSync(
        process.execPath,
        [
          require.resolve("typescript/lib/tsc.js"),
          "-p",
          config,
          "--pretty",
          "false",
        ],
        { encoding: "utf8" },
      );
      assert.ifError(result.error);
      const output = result.stdout + result.stderr;
      if (diagnostic) {
        assert.notEqual(result.status, 0, output);
        assert.match(
          output,
          new RegExp(`error TS\\d+:.*effect\\(${diagnostic}\\)`),
        );
        const other =
          diagnostic === "floatingEffect"
            ? "returnEffectInGen"
            : "floatingEffect";
        assert.doesNotMatch(output, new RegExp(`effect\\(${other}\\)`));
        context.diagnostic(output.trim());
      } else {
        assert.equal(result.status, 0, output);
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
}
