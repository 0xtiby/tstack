# Blog authoring

The blog uses Astro Content Collections and the official `@astrojs/mdx`
integration, compiled to static HTML. It has no CMS, blog API, or client-side
content fetch. It is separate from the public documentation in `apps/docs`.

## Write an article

Create a `.md` or `.mdx` file directly inside `src/content/blog/`. Use a unique
lower-case kebab-case filename such as `first-update.md`. The filename without
its extension is the public ID: `/blog/first-update`. Do not reuse an ID across
Markdown and MDX. Nested article directories and frontmatter slug overrides are
not supported. Keep related images alongside the article.

```yaml
---
title: 'Your first update'
description: 'A short, accurate summary of the article.'
date: '2026-03-29'
author: 'Your editorial team'
tags: [Updates]
draft: true
cover:
  src: ./first-update.png
  alt: 'Describe the information the cover conveys.'
---
```

Title, description, author, and date are required. Text must not be blank.
Use a quoted calendar date in `YYYY-MM-DD` form, not a timestamp or local date.
Impossible dates fail the build. Tags default to an empty list and `draft`
defaults to `false`. A cover is optional; when provided it needs an existing
local image and non-empty, meaningful alternative text. Omit the entire `cover`
object when it is not needed. Markdown body images also need suitable alt text.

Content files are trusted code in Git: MDX can import components and evaluate
expressions at build time. Do not compile untrusted user submissions as MDX.

## Publish and preview

Set `draft: false`, review the content, then rebuild. Drafts are excluded from
both lists and generated article routes in **all modes**, including development.
They cannot be previewed through a draft-only public URL. Future dates do not
schedule publication: use the draft flag until you intend to publish.

`/blog` lists six published articles per page, newest date first. Additional
pages use `/blog/page/2`, `/blog/page/3`, and so on; there is no `/blog/page/1`.
Equal dates sort by ID. Dates are displayed in English using UTC, so the visible
calendar day does not depend on the machine's timezone. The list remains usable
when no articles are published. Tags are labels, not links to tag pages.

Replace or delete `welcome-example.mdx` before publishing your product's blog.
It is explicitly example content by a placeholder editorial team, not a real
customer story. Removing it does not require a code change.

Header and footer navigation use `site.links.blog` from `src/config/site.ts`.
Both list and article routes use the same public layout as the commercial home
page. Article title, description, optional image/alt, date and author are passed
to that layout; the blog does not implement a second SEO pipeline.

## Checks

Run from the standalone boilerplate root:

```sh
pnpm --filter @tstack/website test
pnpm --filter @tstack/website lint
pnpm --filter @tstack/website typecheck
pnpm --filter @tstack/website build
```

The blog contract test builds an isolated copy of the real app with explicitly
validation-only Markdown/MDX entries. It exercises pagination, date ordering,
two opposite timezones, optional covers and the absence of draft routes. These
fixtures replace the sample only inside the temporary test copy and are never
part of the shipped blog.
