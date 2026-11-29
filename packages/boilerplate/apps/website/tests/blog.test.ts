import { execFileSync } from 'node:child_process';
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';

const website = fileURLToPath(new URL('../', import.meta.url));
let root: string;

beforeAll(async () => {
  const cache = join(website, 'node_modules/.cache');
  await mkdir(cache, { recursive: true });
  root = await mkdtemp(join(cache, 'blog-contract-'));
  for (const path of [
    'src',
    'public',
    'astro.config.mjs',
    'seo.config.mjs',
    'package.json',
    'tsconfig.json',
  ]) {
    await cp(join(website, path), join(root, path), { recursive: true });
  }
  await symlink(
    join(website, 'node_modules'),
    join(root, 'node_modules'),
    'dir',
  );
  const content = join(root, 'src/content/blog');
  await rm(content, { recursive: true, force: true });
  await mkdir(content, { recursive: true });
  // Validation-only entries replace the example in an isolated copy, never the real collection.
  for (let day = 1; day <= 7; day++) {
    const id = `day-${String(day).padStart(2, '0')}`;
    await writeFile(
      join(content, `${id}.md`),
      `---
title: Fixture ${id}
description: Validation-only Markdown entry.
date: '2026-03-${String(day).padStart(2, '0')}'
author: Example editorial team
slug: ignored-frontmatter-slug
---
## Markdown body

This is **rendered Markdown**.
`,
    );
  }
  await writeFile(
    join(content, 'a-newest.mdx'),
    `---
title: Newest MDX fixture
description: Validation-only MDX entry with a local cover.
date: '2026-03-29'
author: Example editorial team
tags: [Example, MDX]
cover:
  src: ./cover.svg
  alt: Two overlapping green circles
---
export const note = 'Rendered MDX expression';

## MDX body

<aside aria-label="MDX note">{note}</aside>
`,
  );
  await writeFile(
    join(content, 'cover.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><circle cx="300" cy="200" r="150" fill="#246247"/><circle cx="500" cy="200" r="150" fill="#6d9073"/></svg>',
  );
  await writeFile(
    join(content, 'private-draft.md'),
    `---
title: Private draft marker
description: This must never appear in the static output.
date: '2099-01-01'
author: Example editorial team
draft: true
---
SECRET_DRAFT_BODY
`,
  );
}, 30_000);

afterAll(async () => {
  if (root) await rm(root, { recursive: true, force: true });
});

function build(timezone: string) {
  execFileSync(
    process.execPath,
    [
      join(website, 'node_modules/astro/bin/astro.mjs'),
      'build',
      '--root',
      root,
    ],
    {
      cwd: website,
      env: {
        ...process.env,
        TZ: timezone,
        DEPLOY_STAGE: 'preview',
        SITE_URL: '',
        ASTRO_TELEMETRY_DISABLED: '1',
        CI: 'true',
      },
      stdio: 'pipe',
      timeout: 60_000,
    },
  );
}

const html = (path: string) =>
  readFile(join(root, 'dist', path, 'index.html'), 'utf8');

test('publishes paginated Markdown/MDX in date order without draft routes, independently of timezone', async () => {
  for (const timezone of ['Pacific/Honolulu', 'Pacific/Kiritimati']) {
    build(timezone);
    const first = await html('blog');
    const second = await html('blog/page/2');
    const article = await html('blog/a-newest');
    const links = [
      ...first.matchAll(/href="(\/blog\/(?:a-newest|day-\d+))"/g),
    ].map((match) => match[1]);
    expect(links).toEqual([
      '/blog/a-newest',
      '/blog/day-07',
      '/blog/day-06',
      '/blog/day-05',
      '/blog/day-04',
      '/blog/day-03',
    ]);
    expect(second).toContain('/blog/day-02');
    expect(second).toContain('/blog/day-01');
    expect(second).not.toContain('/blog/day-03');
    expect(first).toContain('href="/blog/page/2"');
    expect(second).toContain('href="/blog"');
    expect(article).toContain('Rendered MDX expression');
    expect(article).toContain('alt="Two overlapping green circles"');
    expect(article).toContain('datetime="2026-03-29"');
    expect(article).toContain('March 29, 2026');
    expect(await html('blog/day-07')).toContain(
      '<strong>rendered Markdown</strong>',
    );
    for (const output of [first, second, article]) {
      expect(output).not.toMatch(
        /private-draft|Private draft marker|SECRET_DRAFT_BODY/,
      );
    }
    await expect(html('blog/private-draft')).rejects.toThrow();
    await expect(html('blog/page/1')).rejects.toThrow();
    await expect(html('blog/page/3')).rejects.toThrow();
  }
}, 120_000);

test('rejects impossible calendar dates and covers without alternative text', async () => {
  const invalid = join(root, 'src/content/blog/invalid.md');
  for (const [date, cover, field] of [
    ["'2026-02-30'", '', 'date'],
    ["'2026-03-01'", 'cover:\n  src: ./cover.svg\n  alt: " "', 'alt'],
  ]) {
    await writeFile(
      invalid,
      `---
title: Invalid metadata fixture
description: Validation only.
date: ${date}
author: Example editorial team
${cover}
---
This entry must fail validation.
`,
    );
    expect(() => build('UTC')).toThrow(field);
  }
  await rm(invalid);
}, 120_000);

test('keeps the blog usable with no published articles', async () => {
  const content = join(root, 'src/content/blog');
  await rm(content, { recursive: true });
  await mkdir(content);
  await writeFile(
    join(content, 'only-draft.md'),
    `---
title: Draft only
description: Validation only.
date: '2026-01-01'
author: Example editorial team
draft: true
---
SECRET_DRAFT_BODY
`,
  );
  build('UTC');
  expect(await html('blog')).toContain('No articles yet. Check back soon.');
  expect(await html('blog')).not.toContain('SECRET_DRAFT_BODY');
  await expect(html('blog/only-draft')).rejects.toThrow();
  await expect(html('blog/page/2')).rejects.toThrow();
}, 60_000);
