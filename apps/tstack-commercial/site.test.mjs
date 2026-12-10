import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("the public site preserves articles, safe destinations and configured metadata", (t) => {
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
      timeout: 60_000,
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
  const articles = [
    [
      "ai-agents-need-an-engineering-harness",
      "AI Agents Need an Engineering Harness",
      "2026-06-02",
      "Tool harnesses give AI hands",
    ],
    [
      "my-ai-agent-workflow-from-raw-idea-to-ready-for-agent-issues",
      "My AI Agent Workflow: From Raw Idea to Ready-for-Agent Issues",
      "2026-06-04",
      "Add billing.",
    ],
    [
      "stop-turning-agent-instructions-into-a-giant-prompt",
      "Stop Turning Your Agent Instructions Into a Giant Prompt",
      "2026-06-07",
      "Less prompt, more operating system",
    ],
  ];
  const feed = readFileSync(join(outdir, "blog/rss.xml"), "utf8");
  const index = readFileSync(join(outdir, "blog/index.html"), "utf8");
  articles.forEach(([slug, title, date, body]) => {
    const html = readFileSync(join(outdir, "blog", slug, "index.html"), "utf8");
    assert.ok(html.includes(title), slug);
    assert.ok(html.includes(body), slug);
    assert.ok(html.includes(`${date}T00:00:00.000Z`), slug);
    assert.ok(html.includes("Build with TStack"), `${slug} final article CTA`);
    assert.ok(index.includes(`/blog/${slug}/`), slug);
    assert.ok(feed.includes(`${origin}/blog/${slug}/`), slug);
    assert.ok(html.includes(`${origin}/blog/${slug}/`), slug);
  });
  assert.equal((feed.match(/<item>/g) ?? []).length, 3);
  assert.ok(index.indexOf(articles[2][0]) < index.indexOf(articles[0][0]));
  const homeHtml = readFileSync(join(outdir, "index.html"), "utf8");
  assert.ok(
    homeHtml.includes("Remote Workflow is planned, not yet available."),
  );
  const docs = readFileSync(join(outdir, "docs/index.html"), "utf8");
  assert.ok(
    docs.includes("Product documentation is being built progressively."),
  );
  for (const route of ["privacy", "terms-of-service"]) {
    const html = readFileSync(join(outdir, route, "index.html"), "utf8");
    assert.doesNotMatch(html, /<pre\b|&lt;\/?(?:p|h2|ul)\b/);
    assert.match(html, /<h2[^>]*>1\./);
    assert.ok(html.includes('href="mailto:support@tstack.dev"'));
  }
  for (const route of ["pricing", "choose-plan"]) {
    assert.ok(
      readFileSync(join(outdir, route, "index.html"), "utf8").includes(
        "https://github.com/0xtiby/tstack",
      ),
    );
  }
  for (const route of ["home", "landing"]) {
    assert.match(
      readFileSync(join(outdir, route, "index.html"), "utf8"),
      /url=\//,
    );
  }
  assert.ok(existsSync(join(outdir, "404.html")));
  readdirSync(outdir, { recursive: true })
    .filter((file) => file.endsWith(".html"))
    .forEach((file) => {
      const html = readFileSync(join(outdir, file), "utf8");
      assert.doesNotMatch(
        html,
        /<form\b|type="email"|href="\/(?:login|signup|account|checkout)(?:\/|")/,
      );
      assert.doesNotMatch(html, /Forma|A little orientation|example plans/);
      for (const [, path] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
        const asset = join(outdir, path);
        assert.ok(
          path.endsWith("/") || extname(path),
          `${file}: canonical route ${path}`,
        );
        assert.ok(
          existsSync(asset) || existsSync(join(asset, "index.html")),
          `${file}: ${path}`,
        );
      }
    });
});
