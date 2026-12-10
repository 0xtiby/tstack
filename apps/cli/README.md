# TStack CLI

Local command-line client for the SaaS HTTP API. The private package currently
provides help, version and usage errors only. API commands will use the generated
HTTP SDK; authentication and business commands are not implemented.

## Run locally

Follow the [workspace setup](../../README.md#setup), then run from the repository root:

```sh
pnpm --filter @tstack/cli dev --help
pnpm --filter @tstack/cli dev --version
pnpm --filter @tstack/cli build
pnpm --filter @tstack/cli exec node dist/index.js --help
pnpm --filter @tstack/cli exec node dist/index.js --version
```

The built Node ESM entry point is `dist/index.js`, exposed as `tstack` through
`package.json#bin` for local linking. No global installation or npm publication is required.
Unknown options and unexpected positional arguments print an error to stderr and exit with status 1.

## Check

```sh
pnpm --filter @tstack/cli lint
pnpm --filter @tstack/cli typecheck
pnpm exec turbo run test --filter=@tstack/cli
```

The Turbo test task builds first, then checks both source and compiled executables.
Root quality commands also include this application.
