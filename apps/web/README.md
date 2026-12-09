# Web

A neutral React application with TanStack Start SSR, file-based Router, Query and Vitest. No auth, business services or SDK client is installed.

## Local development

Use the [workspace toolchain](../../README.md#setup), then run these commands from the repository root:

| Action             | Command                                |
| ------------------ | -------------------------------------- |
| Install            | `pnpm install --frozen-lockfile`       |
| Start the app      | `pnpm --filter @tstack/web dev`        |
| Build client + SSR | `pnpm --filter @tstack/web build`      |
| Preview the build  | `pnpm --filter @tstack/web preview`    |
| Unit tests once    | `pnpm --filter @tstack/web test`       |
| Watch unit tests   | `pnpm --filter @tstack/web test:watch` |
| Lint               | `pnpm --filter @tstack/web lint`       |
| Typecheck          | `pnpm --filter @tstack/web typecheck`  |

Open the address Vite prints. Local development, preview, builds and tests require no Cloudflare token, profile or state. They run Vite directly and never run Alchemy or attach to cloud resources. `alchemy dev` is deliberately not the development script: it can provision infrastructure and attach real bindings.

Root `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` include this app. Vitest uses its own config without Start or deployment plugins. Tests cover accessible home content, per-request Query cache isolation and the official SSR Query hydration/provider path without a duplicate fetch. The committed `src/generated/route-tree.ts` lets typechecking work before a build; Start regenerates it during dev/build and ignores `*.test.*` route files. Generated output is excluded from lint/format, while its consumers are checked.

## Server boundaries

Start keeps its built-in client/server entries. Each `getRouter()` creates a QueryClient; `setupRouterSsrQueryIntegration` owns its provider and hydration. Add real queries only when a feature requires them.

`src/env.server.ts` exposes lazy runtime bindings typed with `Cloudflare.InferEnv<typeof Website>`. Import it only in server code; Start rejects `.server.ts` imports from client code. There are no application bindings yet, only Alchemy's static-asset binding. Keep secrets out of browser imports, query data and `VITE_` variables, which are public. The plain Vite local workflow does not supply Cloudflare bindings.

## Cloudflare deployment

`alchemy.run.ts` owns one `Cloudflare.Website.Vite` resource. Alchemy builds the SSR Worker and static assets with its own Vite integration; do not add `@cloudflare/vite-plugin` or a separate Wrangler deployment. The root package name supplies the stack name `${name}-web`; the Worker adds `-${stage}`.

| Action          | Command from repository root                        |
| --------------- | --------------------------------------------------- |
| Inspect staging | `pnpm --filter @tstack/web plan --stage staging`    |
| Deploy staging  | `pnpm --filter @tstack/web deploy --stage staging`  |
| Delete staging  | `pnpm --filter @tstack/web destroy --stage staging` |

Replace `staging` with `production` only after separate production activation approval. Both stages use the same app-owned stack definition and distinct Worker names. These explicit commands use standard Alchemy authentication, providers and Cloudflare remote state, outside Turbo and quality CI. Before running them, configure the approved Cloudflare account, Alchemy profile/state access and any required secrets outside source control. Even `plan` can bootstrap or write remote state; deletion removes the selected app/stage.

Local validation covers Start SSR, browser hydration/navigation, server-only import protection and the pinned provider's build-only packaging path. This does not prove deployment, live bindings or asset delivery on Cloudflare. Remote bootstrap, staging activation and live smoke checks remain separate; no remote plan or deployment is part of local setup.
