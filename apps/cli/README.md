# TStack CLI

Local command-line client for the SaaS HTTP API, using the generated [SDK](../../packages/sdk/README.md).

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
`package.json#bin` for local linking. To use the command by name, run `npm link --ignore-scripts` in `apps/cli` after building. This links the business CLI into your npm bin directory.
Unknown options and unexpected positional arguments print an error to stderr and exit with status 1.

Set `TSTACK_API_URL` to an absolute HTTP(S) API base URL before running API commands. Queries and fragments are not allowed. Help and version do not require API configuration.

Command structure, SDK usage and output conventions follow the [CLI coding standards](../../docs/coding-standards.md#cli).

## Connect a terminal

Use HTTPS for `TSTACK_API_URL` (HTTP is allowed on loopback). Set the API’s first `CORS_ALLOWED_ORIGINS` entry to the Web app origin so the verification address opens the app.

1. Run `tstack auth login`. This clears previous local credentials. Open the displayed address in a browser, sign in and enter the eight-character terminal code, not the email code.
2. Check the account and approve access. Run `tstack auth whoami` to print its ID and email. The CLI renews access as needed.
3. Run `tstack auth logout` to remove `~/.tstack/cli-auth.json` locally. It contains bearer credentials (mode `0600` on POSIX). Do not share it.

After upgrading, sign in again. The CLI leaves the old `~/.tstack/auth.json` untouched because another application may own it. Remove it manually only if you know it belongs to this CLI.

## Check

```sh
pnpm --filter @tstack/cli lint
pnpm --filter @tstack/cli typecheck
pnpm exec turbo run test --filter=@tstack/cli
```

The Turbo test task builds first, then checks both source and compiled executables.
Root quality commands also include this application.
