# TStack

![TStack logo](assets/logo.png)

A cross-platform SaaS boilerplate built for development with AI agents.

## Version status and branches

**`main` tracks TStack v2, a work in progress. It is not a stable release or a drop-in upgrade from v1.** Expect breaking changes while the new workspace takes shape.

- Use [`v1`](https://github.com/0xtiby/tstack/tree/v1) for the stable codebase and its setup instructions. Existing [v1 releases](https://github.com/0xtiby/tstack/releases) remain available.
- Target `main` for v2 development. The `v2` branch remains available during the transition; new work should target `main` once the transition PR is merged.
- Moving v2 development to `main` does not publish a release. The legacy Release workflow and semantic-release configuration are removed; Quality validates changes without publishing packages, creating releases or deploying applications.

To start from the stable v1 codebase instead of the default branch:

```sh
git clone --branch v1 --single-branch https://github.com/0xtiby/tstack.git tstack-v1
```

## Setup

Use Node.js 24.23.0 (`.node-version`), pnpm 10.28.1 and Turbo 2.11.14.

1. Install the pinned Node.js version with your Node version manager.
2. Run `corepack enable` and `corepack prepare pnpm@10.28.1 --activate`.
3. Run `pnpm install --frozen-lockfile` at the repository root.

## Generate a standalone project

From a Git checkout with the pinned Node version, run `node scripts/tstack.mjs init my-project`. To use `tstack init my-project` from another directory, link this checkout with `npm link --ignore-scripts` first. The generator reads tracked files from the checkout and refuses an existing destination.

Open the new project's README for setup. Its own CLI uses the project slug. Run `pnpm check:init` in this checkout to test a separate generated workspace, including a display name change.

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

- [Universal app](apps/app/README.md): `@tstack/app` serves iOS, Android and Web from one Expo Router project. Start with [local setup](apps/app/README.md#run-locally) or [optional Amp setup](docs/amp.md). See [ADR 0001](docs/adr/0001-use-expo-for-ios-android-and-web.md) for the static Web hosting decision.
- [API](apps/api/README.md): one Worker serves REST and [MCP](apps/api/README.md#mcp) using shared Effect services. The app and [CLI](apps/cli/README.md) use the generated REST SDK.
- [Consumer frontend](apps/consumer-frontend/README.md): static Astro/Nimbus commercial-site template with example pricing, an MDX blog and documentation.
- [TStack commercial](apps/tstack-commercial/README.md): independent Astro site for TStack.

## Quality policy

- `pnpm lint` checks root configuration and runs app lint scripts. ESLint correctness errors block; readability advice (`complexity`, `no-explicit-any`) remains a warning.
- `pnpm format` fixes formatting with Prettier; `pnpm format:check` blocks on formatting errors.
- `pnpm typecheck` runs app type checks. A build alone does not replace this check.
- `pnpm test` runs project test scripts, including the consumer frontend's site metadata checks.
- `pnpm build` includes Web, iOS and Android exports. Run the [simulator check](docs/amp.md#verify-ios-on-a-mac-satellite) separately to verify native behavior.
- `.github/workflows/quality.yml` runs the same commands plus API/SDK drift checks and production builds on pull requests and pushes to `main` or `v2`. Its job keeps the `PR validation` check name required by `main`'s branch protection.

Keep exceptions file-scoped with the check name and a verifiable reason. Temporary workarounds also need a tracking issue and removal condition. Generated folders are excluded from lint/format, not from compilation or integration checks that consume them.
