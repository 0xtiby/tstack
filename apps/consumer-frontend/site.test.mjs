import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("one site URL configures page, Nimbus, RSS and sitemap output", (t) => {
  const home = mkdtempSync(join(tmpdir(), "tstack-site-url-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const outdir = join(home, "dist");
  const origin = "https://metadata-check.invalid";
  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(
        new URL("./bin/astro.mjs", import.meta.resolve("astro/package.json")),
      ),
      "build",
      "--outDir",
      outdir,
    ],
    {
      cwd: import.meta.dirname,
      encoding: "utf8",
      timeout: 30_000,
      env: {
        PATH: process.env.PATH,
        HOME: home,
        SITE_URL: origin,
        ASTRO_TELEMETRY_DISABLED: "1",
      },
    },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  for (const route of ["", "docs/"]) {
    const html = readFileSync(join(outdir, route, "index.html"), "utf8");
    assert.equal(
      html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1],
      `${origin}/${route}`,
    );
  }
  for (const file of ["blog/rss.xml", "sitemap-index.xml", "sitemap-0.xml"]) {
    const xml = readFileSync(join(outdir, file), "utf8");
    const urls = [...xml.matchAll(/<(?:link|loc)>(https?:[^<]+)</g)];
    assert.ok(urls.length > 0, file);
    for (const [, url] of urls) assert.equal(new URL(url).origin, origin, file);
  }
});
