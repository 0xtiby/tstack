# TStack CLI

Local command-line client for the SaaS HTTP API, using the generated [SDK](../../packages/sdk/README.md).
Authentication and business commands are not implemented.

## Run locally

Follow the [workspace setup](../../README.md#setup), then run from the repository root:

```sh
pnpm --filter @tstack/sdk build
pnpm --filter @tstack/cli dev --help
pnpm --filter @tstack/cli dev --version
pnpm --filter @tstack/cli build
pnpm --filter @tstack/cli exec node dist/index.js --help
pnpm --filter @tstack/cli exec node dist/index.js --version
```

The built Node ESM entry point is `dist/index.js`, exposed as `tstack` through
`package.json#bin` for local linking. No global installation or npm publication is required.
Unknown options and unexpected positional arguments print an error to stderr and exit with status 1.

Set `TSTACK_API_URL` to an absolute HTTP(S) API base URL before running API commands. Queries and fragments are not allowed. Help and version do not require API configuration.

Command structure, SDK usage and output conventions follow the [CLI coding standards](../../docs/coding-standards.md#cli).

## Check

```sh
pnpm --filter @tstack/cli lint
pnpm --filter @tstack/cli typecheck
pnpm exec turbo run test --filter=@tstack/cli
```

The Turbo test task builds first, then checks both source and compiled executables.
Root quality commands also include this application.
