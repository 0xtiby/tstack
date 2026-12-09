# Consumer frontend

A static Astro/Nimbus commercial-site template with example pricing, an MDX blog and documentation.

## Run locally

1. Follow the [workspace setup](../../README.md#setup).
2. Run `pnpm dev` from the repository root and open the address printed by Astro.
3. Run `pnpm build`, then `pnpm --filter @tstack/consumer-frontend preview` to inspect production output.

## Routes

- `/`: product promise, features and calls to action.
- `/pricing/`: example plans; all actions open the getting-started guide, with no payments.
- `/blog/`: chronological MDX articles; feed at `/blog/rss.xml`.
- `/docs/`: Nimbus `guides` collection, including getting-started and customization guides. Only this section has the Nimbus-generated documentation navigation.

## Customize

- Edit `src/site.ts` for the name, canonical URL, assets and link destinations. Replace `https://example.com` before publishing; Nimbus intentionally warns about this placeholder during builds.
- Edit `src/i18n/en.ts` for English interface text, including page copy, navigation, metadata and accessibility labels. Components own markup; articles and guides stay in MDX. No translation package or language routing is installed.
- Edit `src/styles/site.css` for colors and `src/content/` for blog articles and guides.
- Replace `public/logo.svg` and `public/social.png`. Nimbus supplies the sitemap. Search is disabled.

## Quality checks

- `pnpm lint` checks JavaScript/TypeScript and Astro frontmatter, templates and client scripts.
- `pnpm format:check` includes Astro formatting.
- `pnpm typecheck` runs `astro check`, combining Astro's strict preset with the root `tsconfig.base.json`.
- `pnpm build` generates seven example pages in `dist/`, which Turbo caches.
- No application test suite exists yet; zero Turbo test tasks do not validate the app.

Run these commands from the repository root; see the [shared quality policy](../../README.md#quality-policy) for blocking errors and advisory warnings.
