import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const website = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const boilerplate = resolve(website, '../..');
const scratch = resolve(website, '../../.amp/in/orb-backup');

function buildWebsite(
  env: Record<string, string>,
  setup?: (root: string) => void,
  runner: 'astro' | 'turbo' = 'astro',
) {
  mkdirSync(scratch, { recursive: true });
  const workspace = mkdtempSync(join(scratch, 'seo-'));
  const root = runner === 'turbo' ? join(workspace, 'apps/website') : workspace;
  mkdirSync(root, { recursive: true });
  if (runner === 'turbo') {
    for (const path of [
      'package.json',
      'pnpm-workspace.yaml',
      'pnpm-lock.yaml',
      'turbo.json',
    ]) {
      cpSync(join(boilerplate, path), join(workspace, path));
    }
    symlinkSync(
      join(boilerplate, 'node_modules'),
      join(workspace, 'node_modules'),
      'dir',
    );
  }
  for (const path of [
    'src',
    'public',
    'astro.config.mjs',
    'seo.config.mjs',
    'package.json',
    'tsconfig.json',
  ]) {
    cpSync(join(website, path), join(root, path), { recursive: true });
  }
  symlinkSync(join(website, 'node_modules'), join(root, 'node_modules'), 'dir');
  setup?.(root);
  const rebuild = (values: Record<string, string>) => {
    execFileSync(
      runner === 'turbo'
        ? join(boilerplate, 'node_modules/.bin/turbo')
        : join(website, 'node_modules/.bin/astro'),
      runner === 'turbo'
        ? [
            'run',
            'build',
            '--filter=@tstack/website',
            '--only',
            '--env-mode=strict',
          ]
        : ['build', '--root', root],
      {
        cwd: runner === 'turbo' ? workspace : website,
        env: { ...process.env, SITE_URL: '', DEPLOY_STAGE: '', ...values },
        stdio: 'pipe',
        timeout: 60_000,
      },
    );
  };
  rebuild(env);
  return Object.assign(
    (path: string) => readFileSync(join(root, 'dist', path), 'utf8'),
    {
      rebuild,
      files: () =>
        readdirSync(join(root, 'dist'), { recursive: true }).map(String),
    },
  );
}

it('builds one canonical and matching sitemap from the declared public origin', () => {
  const output = buildWebsite({
    SITE_URL: 'https://product.acme.dev',
    DEPLOY_STAGE: 'production',
    PUBLIC_API_URL: 'https://api.acme.dev',
    PUBLIC_EMAIL_CAPTURE_PROTECTION: 'disabled',
  });
  const home = output('index.html');
  expect(home.match(/rel="canonical"/g)).toHaveLength(1);
  expect(home.match(/<title>/g)).toHaveLength(1);
  expect(home.match(/name="description"/g)).toHaveLength(1);
  expect(home).toContain('content="index, follow"');
  expect(home).toContain(
    'property="og:image" content="https://product.acme.dev/social.png"',
  );
  expect(home).toContain(
    'name="twitter:image" content="https://product.acme.dev/social.png"',
  );
  expect(home).not.toContain('application/ld+json');
  expect(home).toContain('href="https://product.acme.dev/"');
  expect(output('sitemap-0.xml')).toContain(
    '<loc>https://product.acme.dev/</loc>',
  );
  expect(output('robots.txt')).toContain(
    'Sitemap: https://product.acme.dev/sitemap-index.xml',
  );
  for (const [path, heading] of [
    ['privacy', 'Privacy Policy'],
    ['terms-of-service', 'Terms of Service'],
  ]) {
    const page = output(`${path}/index.html`);
    expect(page).toMatch(new RegExp(`<h1[^>]*>${heading}</h1>`));
    expect(page).toContain('Replaceable legal template');
    expect(page).toContain('[OPERATOR_LEGAL_NAME]');
    expect(page).not.toContain('mailto:[');
    expect(page.match(/<title>/g)).toHaveLength(1);
    expect(page).toContain(`<title>${heading} — Your SaaS</title>`);
    expect(page).toContain(
      `rel="canonical" href="https://product.acme.dev/${path}"`,
    );
    expect(page).toContain('content="index, follow"');
    expect(output('sitemap-0.xml')).toContain(
      `<loc>https://product.acme.dev/${path}</loc>`,
    );
    for (const publicPage of [home, output('pre-launch/index.html'), page]) {
      expect(publicPage).toContain(`href="/${path}"`);
    }
  }
  for (const publicPage of [home, output('pre-launch/index.html')]) {
    const capture = publicPage.match(
      /<email-capture-form[\s\S]*?<\/email-capture-form>/,
    )?.[0];
    expect(capture).toBeDefined();
    expect(capture).toContain('href="/privacy"');
    const consent = capture?.match(
      /<label[^>]*class="capture-consent"[\s\S]*?<\/label>/,
    )?.[0];
    expect(consent).toContain('name="consent"');
    expect(consent).toContain('required');
    expect(consent).not.toContain('<a ');
  }
}, 60_000);

it.each(['https://policies.acme.dev/privacy', undefined])(
  'uses the configured privacy destination (%s) in footer and capture without changing consent',
  (privacy) => {
    const output = buildWebsite(
      {
        PUBLIC_API_URL: 'https://api.acme.dev',
        PUBLIC_EMAIL_CAPTURE_PROTECTION: 'disabled',
      },
      (root) => {
        const path = join(root, 'src/config/site.ts');
        writeFileSync(
          path,
          `${readFileSync(path, 'utf8')}\nsite.links.privacy = ${JSON.stringify(privacy) ?? 'undefined'};\n`,
        );
      },
    );
    for (const path of ['index.html', 'pre-launch/index.html']) {
      const page = output(path);
      const capture = page.match(
        /<email-capture-form[\s\S]*?<\/email-capture-form>/,
      )![0];
      const footer = page.match(/<footer[\s\S]*?<\/footer>/)![0];
      for (const region of [capture, footer]) {
        expect(region).not.toContain('href="/privacy"');
        if (privacy) expect(region).toContain(`href="${privacy}"`);
        else expect(region).not.toContain('href="undefined"');
      }
      expect(capture).toContain('I agree to receive product updates by email.');
      if (!privacy) expect(capture).not.toContain('<a ');
    }
  },
  60_000,
);

it('does not restore a stale production sitemap across repeated strict Turbo stage builds', () => {
  const production = {
    SITE_URL: 'https://product.acme.dev',
    DEPLOY_STAGE: 'production',
  };
  const preview = {
    SITE_URL: 'https://preview.acme.dev',
    DEPLOY_STAGE: 'preview',
  };
  const output = buildWebsite(production, undefined, 'turbo');
  output.rebuild(preview);
  expect(() => output('sitemap-index.xml')).toThrow(/ENOENT/);
  output.rebuild(production);
  expect(output('sitemap-0.xml')).toContain('https://product.acme.dev/');
  output.rebuild(preview);
  expect(output('index.html')).toContain('content="noindex, nofollow"');
  expect(output('index.html')).toContain(
    'rel="canonical" href="https://preview.acme.dev/"',
  );
  expect(output('robots.txt')).toBe('User-agent: *\nDisallow: /\n');
  expect(() => output('sitemap-index.xml')).toThrow(/ENOENT/);
  expect(() => output('sitemap-0.xml')).toThrow(/ENOENT/);
}, 60_000);

it('escapes page metadata and preserves real configured identity in JSON-LD', () => {
  const title = 'A & "B" </script><script id="injected">';
  const description = 'Read <this> & "that"';
  const output = buildWebsite(
    { SITE_URL: 'https://product.acme.dev', DEPLOY_STAGE: 'production' },
    (root) => {
      writeFileSync(
        join(root, 'src/pages/seo-contract.astro'),
        `---
import SiteLayout from '../layouts/site-layout.astro';
import { site } from '../config/site';
const config = { ...site, identity: { name: ${JSON.stringify(title)} }, metadata: { ...site.metadata, title: ${JSON.stringify(title)}, description: ${JSON.stringify(description)} } };
---
<SiteLayout config={config}><h1>Contract fixture</h1></SiteLayout>
`,
      );
    },
  );
  const page = output('seo-contract/index.html');
  expect(page).not.toContain('<script id="injected">');
  expect(page).toContain('&lt;/script&gt;');
  const json = page.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  )?.[1];
  expect(json).toBeDefined();
  expect(JSON.parse(json!)).toEqual([
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': 'https://product.acme.dev/#website',
      name: title,
      url: 'https://product.acme.dev/',
    },
  ]);
}, 60_000);

it('keeps public routes, article metadata, covers and sitemap in agreement without drafts', () => {
  const title = 'Guide & "Growth" </script><script id="injected">';
  const description = 'Read <this> & "that"';
  const author = 'Editorial & "Research"';
  const output = buildWebsite(
    { SITE_URL: 'https://product.acme.dev', DEPLOY_STAGE: 'production' },
    (root) => {
      const content = join(root, 'src/content/blog');
      rmSync(content, { recursive: true });
      mkdirSync(content);
      cpSync(join(root, 'public/social.png'), join(content, 'cover.png'));
      for (let day = 1; day <= 7; day++) {
        writeFileSync(
          join(content, `seo-${day}.md`),
          `---
title: ${JSON.stringify(day === 7 ? title : `Article ${day}`)}
description: ${JSON.stringify(description)}
date: '2026-02-0${day}'
author: ${JSON.stringify(author)}
${day === 7 ? 'cover:\n  src: ./cover.png\n  alt: A local cover' : ''}
---
Published article.
`,
        );
      }
      writeFileSync(
        join(content, 'hidden-draft.md'),
        `---
title: Hidden draft marker
description: Never public.
date: '2099-01-01'
author: Draft author
draft: true
---
PRIVATE_DRAFT_BODY
`,
      );
    },
  );
  const paths = [
    '/',
    '/pre-launch',
    '/privacy',
    '/terms-of-service',
    '/blog',
    '/blog/page/2',
    ...Array.from({ length: 7 }, (_, i) => `/blog/seo-${i + 1}`),
  ];
  const sitemap = output('sitemap-0.xml');
  const locations = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(
    (match) => match[1],
  );
  expect(locations.sort()).toEqual(
    paths.map((path) => `https://product.acme.dev${path}`).sort(),
  );
  const titles: string[] = [];
  for (const path of paths) {
    const page = output(
      path === '/' ? 'index.html' : `${path.slice(1)}/index.html`,
    );
    const canonical = `https://product.acme.dev${path}`;
    expect(page.match(/rel="canonical"/g)).toHaveLength(1);
    expect(page).toContain(`rel="canonical" href="${canonical}"`);
    expect(page).toContain(`property="og:url" content="${canonical}"`);
    expect(page).toContain('content="index, follow"');
    for (const key of [
      'description',
      'og:title',
      'og:description',
      'og:image',
      'twitter:title',
      'twitter:description',
      'twitter:image',
    ]) {
      expect(
        page.match(new RegExp(`(?:name|property)="${key}"`, 'g')),
      ).toHaveLength(1);
    }
    const titleMatches = [...page.matchAll(/<title>(.*?)<\/title>/g)];
    expect(titleMatches).toHaveLength(1);
    titles.push(titleMatches[0][1]);
    expect(page).not.toMatch(
      /hidden-draft|Hidden draft marker|PRIVATE_DRAFT_BODY|<script id="injected">/,
    );
  }
  expect(new Set(titles).size).toBe(paths.length);
  expect(() => output('blog/hidden-draft/index.html')).toThrow(/ENOENT/);
  expect(sitemap).not.toContain('hidden-draft');
  for (const file of output
    .files()
    .filter((path) => /\.(html|xml|js|json|txt)$/.test(path))) {
    expect(output(file)).not.toMatch(
      /hidden-draft|Hidden draft marker|PRIVATE_DRAFT_BODY/,
    );
  }
  const covered = output('blog/seo-7/index.html');
  const cover = covered.match(/property="og:image" content="([^"]+)"/)?.[1];
  expect(cover).toMatch(/^https:\/\/product\.acme\.dev\/_astro\/cover\./);
  expect(covered).toContain(`name="twitter:image" content="${cover}"`);
  expect(covered).toContain('property="og:image:alt" content="A local cover"');
  expect(covered).toContain(
    'property="article:published_time" content="2026-02-07T00:00:00Z"',
  );
  const article = JSON.parse(
    covered.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    )![1],
  );
  expect(article).toEqual([
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: title,
      description,
      url: 'https://product.acme.dev/blog/seo-7',
      mainEntityOfPage: 'https://product.acme.dev/blog/seo-7',
      datePublished: '2026-02-07',
      author: { name: author },
      image: cover,
    },
  ]);
  expect(output('blog/seo-1/index.html')).toContain(
    'property="og:image" content="https://product.acme.dev/social.png"',
  );
}, 60_000);

it.each(['', 'staging', 'preview'])(
  'keeps a %s build noindex even when given a public origin',
  (stage) => {
    const output = buildWebsite({
      SITE_URL: 'https://product.acme.dev',
      DEPLOY_STAGE: stage,
    });
    for (const file of output
      .files()
      .filter((path) => path.endsWith('.html'))) {
      expect(output(file)).toContain('content="noindex, nofollow"');
      expect(output(file)).not.toContain('rel="sitemap"');
    }
    expect(output('robots.txt')).toBe('User-agent: *\nDisallow: /\n');
    expect(() => output('sitemap-index.xml')).toThrow(/ENOENT/);
  },
  60_000,
);

it('does not invent a local canonical, image URL or identity without an origin', () => {
  const output = buildWebsite({});
  for (const path of [
    'index.html',
    'privacy/index.html',
    'terms-of-service/index.html',
  ]) {
    const page = output(path);
    expect(page).toContain('content="noindex, nofollow"');
    expect(page).not.toMatch(
      /rel="canonical"|property="og:url"|property="og:image"|application\/ld\+json/,
    );
  }
  expect(output('robots.txt')).toBe('User-agent: *\nDisallow: /\n');
  expect(() => output('sitemap-0.xml')).toThrow(/ENOENT/);
}, 60_000);

it.each([
  '',
  'not-a-url',
  'http://product.acme.dev',
  'https://localhost',
  'https://127.0.0.1',
  'https://product.acme.test',
  'https://example.com',
  'https://staging.example.org',
  'https://user:password@product.acme.dev',
  'https://product.acme.dev/path',
  'https://product.acme.dev?query=1',
])(
  'refuses production with an absent or invalid SITE_URL: %s',
  (origin) => {
    expect(() =>
      buildWebsite({ SITE_URL: origin, DEPLOY_STAGE: 'production' }),
    ).toThrow(/SITE_URL/);
  },
  60_000,
);
