# TStack CLI

Local command-line client for the SaaS HTTP API. The private package provides
help, version and a health command using the plain [SDK](../../packages/sdk/README.md).
Authentication and business commands are not implemented.

## Run locally

Follow the [workspace setup](../../README.md#setup), then run from the repository root:

```sh
pnpm --filter @tstack/sdk build
pnpm --filter @tstack/cli dev --help
pnpm --filter @tstack/cli dev --version
TSTACK_API_URL=http://localhost:3000 pnpm --filter @tstack/cli dev health
pnpm --filter @tstack/cli build
pnpm --filter @tstack/cli exec node dist/index.js --help
pnpm --filter @tstack/cli exec node dist/index.js --version
TSTACK_API_URL=http://localhost:3000 pnpm --filter @tstack/cli exec node dist/index.js health
```

The built Node ESM entry point is `dist/index.js`, exposed as `tstack` through
`package.json#bin` for local linking. No global installation or npm publication is required.
Unknown options and unexpected positional arguments print an error to stderr and exit with status 1.

## Health example

Start the [API](../api/README.md) and set `TSTACK_API_URL` to its absolute HTTP(S)
base URL. Path prefixes are supported; queries and fragments are not. There is no
default API target. Only `health` reads this configuration; help and version do not require it.

```sh
TSTACK_API_URL=http://localhost:3000 tstack health
# {"status":"ok"}
```

The `tstack` form assumes local linking; the workspace commands above need no linking.
The command sends `GET /health` without authentication and writes the API JSON body
to stdout. Missing or invalid configuration, failed HTTP responses and request errors
write an actionable message to stderr and exit with status 1. Errors omit raw API
payloads and configured URLs.

Command structure, SDK usage and output conventions follow the [CLI coding standards](../../docs/coding-standards.md#cli).

## Check

```sh
pnpm --filter @tstack/cli lint
pnpm --filter @tstack/cli typecheck
pnpm exec turbo run test --filter=@tstack/cli
```

The Turbo test task builds first, then checks both source and compiled executables.
Root quality commands also include this application.
