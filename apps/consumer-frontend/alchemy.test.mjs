import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// The CLI's optional npm update notification may fail offline. Every other
// network attempt is fatal, including requests a provider might otherwise catch.
const offline = `
  import http from 'node:http';
  import https from 'node:https';
  import net from 'node:net';
  import tls from 'node:tls';
  import { syncBuiltinESMExports } from 'node:module';
  const blocked = () => {
    process.stderr.write('UNEXPECTED_NETWORK_ACCESS');
    process.exit(98);
  };
  globalThis.fetch = (input) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? input.href);
    if (['registry.npmjs.org', 'telemetry.astro.build'].includes(url.hostname)) return Promise.reject(new Error('Offline'));
    return blocked();
  };
  http.request = http.get = https.request = https.get = blocked;
  net.connect = net.createConnection = tls.connect = blocked;
  net.Socket.prototype.connect = blocked;
  syncBuiltinESMExports();
`;

test("cloud commands fail closed before remote state or provider access", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "tstack-cloud-guard-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cases = [
    {
      command: "plan",
      stage: "prod",
      error: /Select --stage staging or --stage production/,
    },
    {
      command: "plan",
      stage: "staging",
      error: /Cloud activation is deferred to BIT-17/,
    },
    {
      command: "deploy",
      stage: "production",
      error: /Cloud activation is deferred to BIT-17/,
    },
    {
      command: "destroy",
      stage: "staging",
      error: /Cloud activation is deferred to BIT-17/,
    },
    {
      command: "plan",
      stage: "staging",
      env: { ALCHEMY_STATE_BACKEND: "cloudflare" },
      error: /Set an explicit CLOUDFLARE_ACCOUNT_ID/,
    },
    {
      command: "plan",
      stage: "production",
      env: {
        ALCHEMY_STATE_BACKEND: "cloudflare",
        CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
      },
      error: /Provide CLOUDFLARE_API_TOKEN/,
    },
  ];

  for (const [index, scenario] of cases.entries()) {
    await t.test(
      `${scenario.command} ${scenario.stage} guard ${index + 1}`,
      () => {
        const result = spawnSync(
          process.execPath,
          [
            fileURLToPath(
              new URL("../bin/cli.js", import.meta.resolve("alchemy")),
            ),
            scenario.command,
            "--stage",
            scenario.stage,
            "--no-input",
          ],
          {
            cwd: import.meta.dirname,
            encoding: "utf8",
            timeout: 30_000,
            env: {
              PATH: process.env.PATH,
              HOME: home,
              CI: "true",
              DO_NOT_TRACK: "1",
              ALCHEMY_DIR: join(home, `state-${index}`),
              NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(offline)}`,
              ...scenario.env,
            },
          },
        );
        assert.ifError(result.error);
        const output = result.stdout + result.stderr;
        assert.equal(result.status, 1, output);
        assert.doesNotMatch(output, /UNEXPECTED_NETWORK_ACCESS/);
        assert.match(output, scenario.error);
      },
    );
  }
});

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
        NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(offline)}`,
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
