# TStack

![TStack logo](assets/logo.png)

A cross-platform SaaS boilerplate built for development with AI agents.

## Setup

Use Node.js 24.23.0 (`.node-version`), pnpm 10.28.1 and Turbo 2.11.14.

1. Install the pinned Node.js version with your Node version manager.
2. Run `corepack enable` and `corepack prepare pnpm@10.28.1 --activate`.
3. Run `pnpm install --frozen-lockfile` at the repository root.

## Workspace commands

Applications live in `apps/*`; shared packages live in `packages/*`. There is one workspace and one root lockfile.

- `pnpm dev`: start persistent, uncached development tasks.
- `pnpm build`: build projects after their workspace dependencies.
- `pnpm lint`: check root configuration and run project lint checks.
- `pnpm typecheck`: run project type checks after dependency builds.
- `pnpm test`: run project tests after dependency builds.

The first real app is `apps/consumer-frontend`, a static Astro/Nimbus site. Its build caches `dist/**`; shared lint and TypeScript configuration changes invalidate project task caches. Turbo runs without matching tasks do not validate applications.

## Quality policy

- `pnpm lint` checks root configuration and app JavaScript/TypeScript plus Astro frontmatter, templates and client scripts. ESLint correctness errors block; readability advice (`complexity`, `no-explicit-any`) remains a warning.
- `pnpm format` fixes formatting with Prettier; `pnpm format:check` blocks on formatting errors.
- `pnpm typecheck` runs `astro check` for the consumer app, combining Astro's strict preset with `tsconfig.base.json`. A build alone does not replace this check.
- `pnpm test` runs existing project test scripts. No test suites exist yet; zero tasks means not applicable.
- `.github/workflows/quality.yml` runs the same commands plus production builds. Configuring this workflow does not mean GitHub has executed it.

Keep exceptions file-scoped with the check name and a verifiable reason. Temporary workarounds also need a tracking issue and removal condition. Generated folders are excluded from lint/format, not from compilation or integration checks that consume them.

Prettier includes Astro formatting. React/TanStack, Expo (without DOM rules) and Effect checks arrive with their real apps. Effect's `floatingEffect` and `returnEffectInGen` will block then; simplification advice will not. Those future checks are not installed.

## Consumer site

Run `pnpm dev` and open the address printed by Astro. Run `pnpm --filter @tstack/consumer-frontend preview` after a production build to inspect the static output.

- `/`: product promise, features and calls to action.
- `/pricing/`: example plans; all actions open the getting-started guide, with no payments.
- `/blog/`: chronological MDX articles; feed at `/blog/rss.xml`.
- `/docs/`: Nimbus `guides` collection, including getting-started and customization guides. Only this section has the Nimbus-generated documentation navigation.

Edit the app's `src/site.ts` for its name, URL, logo and links; `src/styles/site.css` for colors; and `src/content/` for articles and guides. Replace the example canonical origin `https://example.com` before publishing; Nimbus intentionally warns about it during builds. Social previews use `public/social.png`; Nimbus supplies the sitemap. Search is disabled in this minimal template.

Copy this app later for an independently branded site. There is no `tstack-commercial` app, API, SDK, authentication, billing or deployment automation in this foundation. Future infrastructure uses Alchemy core, not Alchemy Domain.
