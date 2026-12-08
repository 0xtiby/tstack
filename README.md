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

No projects exist yet. These commands provide orchestration only; a run with no tasks does not validate an application. Build outputs must be declared by each real project before claiming output caching. Formatting and shared quality tooling arrive separately; `format` and `format:check` are reserved for Prettier.
