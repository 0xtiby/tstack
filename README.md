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
- `pnpm sdk:generate`: export the API contract and regenerate the private [SDK](packages/sdk/README.md); commit both outputs with API changes.
- `pnpm sdk:check`: regenerate and reject API/SDK drift, as CI does on a clean checkout.

Shared lint and TypeScript configuration changes invalidate project task caches.

## Agent harness

The [harness](packages/harness/README.md) provides shared engineering doctrine and skills grouped into Plan, Build, Release, Operate and Misc. Start with [AGENTS.md](AGENTS.md); project-specific context and conventions live in `docs/`.

## Workspace applications

- [Consumer frontend](apps/consumer-frontend/README.md): static Astro/Nimbus commercial-site template with example pricing, an MDX blog and documentation.

## Quality policy

- `pnpm lint` checks root configuration and runs app lint scripts. ESLint correctness errors block; readability advice (`complexity`, `no-explicit-any`) remains a warning.
- `pnpm format` fixes formatting with Prettier; `pnpm format:check` blocks on formatting errors.
- `pnpm typecheck` runs app type checks. A build alone does not replace this check.
- `pnpm test` runs project test scripts, including the consumer frontend's site metadata checks.
- `.github/workflows/quality.yml` runs the same commands plus production builds. Configuring this workflow does not mean GitHub has executed it.

Keep exceptions file-scoped with the check name and a verifiable reason. Temporary workarounds also need a tracking issue and removal condition. Generated folders are excluded from lint/format, not from compilation or integration checks that consume them.
