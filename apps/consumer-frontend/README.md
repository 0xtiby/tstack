# Consumer frontend

A static Astro/Nimbus commercial-site template with example pricing, an MDX blog and documentation.

## Run locally

1. Follow the [workspace setup](../../README.md#setup).
2. Run `pnpm dev` from the repository root and open the address printed by Astro.
3. Run `pnpm build`, then `pnpm --filter @tstack/consumer-frontend preview` to inspect production output.

Local development and preview use Astro and do not require Cloudflare credentials.

## Routes

- `/`: product promise, features and calls to action.
- `/pricing/`: example plans; all actions open the getting-started guide, with no payments.
- `/blog/`: chronological MDX articles; feed at `/blog/rss.xml`.
- `/docs/`: Nimbus `guides` collection, including getting-started and customization guides. Only this section has the Nimbus-generated documentation navigation.

## Customize

- Edit `src/site.ts` for the name, assets and link destinations. Set `SITE_URL` at build time for canonical metadata, Nimbus, RSS and sitemap; the local default is `http://localhost:4321`. For example, `SITE_URL=https://your-site.example pnpm build` from the root. Turbo includes this value in the build cache key.
- Edit `src/i18n/en.ts` for English interface text, including page copy, navigation, metadata and accessibility labels. Components own markup; articles and guides stay in MDX. No translation package or language routing is installed.
- Edit `src/styles/site.css` for colors and `src/content/` for blog articles and guides.
- Replace `public/logo.svg` and `public/social.png`. Nimbus supplies the sitemap. Search is disabled.

## Quality checks

- `pnpm lint` checks JavaScript/TypeScript and Astro frontmatter, templates and client scripts.
- `pnpm format:check` includes Astro formatting.
- `pnpm typecheck` runs `astro check` and an explicit TypeScript check of `alchemy.run.ts`, reusing the root `tsconfig.base.json`.
- `pnpm build` generates seven example pages in `dist/`, which Turbo caches.
- `pnpm test` builds temporary static output to verify the configured site URL across pages, Nimbus, RSS and sitemaps.

Run these commands from the repository root; see the [shared quality policy](../../README.md#quality-policy) for blocking errors and advisory warnings.

## Deployment

`alchemy.run.ts` owns one `tstack-consumer-frontend` stack. It builds this app only and prepares an assets-only Worker named `tstack-consumer-frontend-staging` or `tstack-consumer-frontend-production`. No server handler, SSR, application secret, Alchemy Domain or custom domain is required. Asset routing preserves trailing slashes and returns 404 for missing files instead of an SPA fallback.

When copying this template, rename its package, stack and Worker prefix. A new package name alone does not isolate cloud resources.

Configure Cloudflare authentication through Alchemy's environment variables or a profile. Set `SITE_URL` to the site's public URL for the build. These examples target `staging`; use `production` for production.

| Action                | Command from repository root                                      |
| --------------------- | ----------------------------------------------------------------- |
| Inspect changes       | `pnpm --filter @tstack/consumer-frontend plan --stage staging`    |
| Deploy this site      | `pnpm --filter @tstack/consumer-frontend deploy --stage staging`  |
| Delete this app/stage | `pnpm --filter @tstack/consumer-frontend destroy --stage staging` |

Commands use Alchemy's standard stage and credential resolution and run outside Turbo caching and quality CI. The stack uses Cloudflare remote state; `plan` can bootstrap or update its infrastructure. `destroy` targets this app/stage, not the shared state service.
