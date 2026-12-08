# TStack

![TStack logo](assets/logo.png)

A cross-platform SaaS boilerplate built for development with AI agents.

## Setup

Use Node.js 24.13.0 (`.node-version`), pnpm 10.28.1 and Turbo 2.11.14.

1. Install the pinned Node.js version with your Node version manager.
2. Run `corepack enable` and `corepack prepare pnpm@10.28.1 --activate`.
3. Run `pnpm install --frozen-lockfile` at the repository root.

## Workspace commands

Applications live in `apps/*`; shared packages live in `packages/*`. There is one workspace and one root lockfile.

- `pnpm dev`: start persistent, uncached development tasks.
- `pnpm build`: build projects after their workspace dependencies.
- `pnpm lint`: run project lint checks.
- `pnpm typecheck`: run project type checks after dependency builds.
- `pnpm test`: run project tests after dependency builds.

No projects exist yet. Turbo runs without project tasks do not validate applications. Build outputs must be declared by each real project before claiming output caching.

## Quality policy

- `pnpm lint` checks root JavaScript/TypeScript and runs project lint tasks. ESLint correctness errors block; readability advice (`complexity`, `no-explicit-any`) remains a warning.
- `pnpm format` fixes formatting with Prettier; `pnpm format:check` blocks on formatting errors.
- `pnpm typecheck` runs project type checks. `tsconfig.base.json` supplies shared strict settings, not a complete application check.
- `pnpm test` runs existing project test scripts. No test suites exist yet; zero tasks means not applicable.
- `.github/workflows/quality.yml` runs the same commands plus production builds. Configuring this workflow does not mean GitHub has executed it.

Keep exceptions file-scoped with the check name and a verifiable reason. Temporary workarounds also need a tracking issue and removal condition. Generated folders are excluded from lint/format, not from compilation or integration checks that consume them.

Astro linting, formatting and `astro check` arrive with the consumer site. React/TanStack, Expo (without DOM rules) and Effect checks arrive with their real apps. Effect's `floatingEffect` and `returnEffectInGen` will block then; simplification advice will not. None of those future checks are installed here yet.
