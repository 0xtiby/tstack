# API

An Effect HttpApi running on a Cloudflare Worker. `GET /health` returns `200 application/json` with `{"status":"ok"}`. No account, storage or other resource binding is needed for health.

## Local development

1. Follow the [workspace setup](../../README.md#setup).
2. Run `pnpm --filter @tstack/api dev` from the repository root.
3. Request `/health` at the address printed by Alchemy. `/openapi.json` serves the HTTP contract.

Alchemy dev uses local workerd providers and local state under `.alchemy/`, without Cloudflare credentials or profiles. The stack selects `localState()` only when `AlchemyContext.dev` is true. Other Alchemy commands retain their standard Cloudflare provider/state behavior.

`src/worker-config.ts` shares the compatibility date and flags between the Worker declaration, standalone build and runtime tests. It pins the date to `2026-11-02`, the newest date supported by Alchemy beta.87's local runtime, so these entrypoints cannot drift. No Node compatibility flag is required.

## Code organization

- `src/features/health/health.schema.ts` defines the health response schema.
- `src/features/health/health.routes.ts` declares the health HTTP group and endpoints.
- `src/features/health/health.service.ts` provides the Effect health service and its Layer.
- `src/features/health/health.handler.ts` connects the HTTP group to the service.
- `src/api.ts` assembles feature route groups and OpenAPI metadata; `src/server.ts` assembles handler Layers and the HTTP runtime.
- `src/worker.ts` provides service implementations to the server inside the Alchemy Worker; `alchemy.run.ts` owns deployment composition.

## Checks and contract export

- `pnpm --filter @tstack/api build` bundles the real Effect Worker with Alchemy's Worker bundler into `dist/worker.js`. It does not evaluate the deployment stack or provision resources.
- `pnpm sdk:generate` deterministically exports `generated/openapi.json` from `src/api.ts`, then generates the private [SDK](../../packages/sdk/README.md). Commit both outputs after changing the contract; never edit them manually. `pnpm --filter @tstack/api openapi` remains available for exporting only the JSON.
- `pnpm --filter @tstack/api typecheck` checks Worker code with Workers types and tooling/stack code separately with Node types.
- `pnpm exec turbo run test --filter=@tstack/api` builds the SDK dependency, exercises the bundled Worker in Miniflare/workerd, checks the exported contract and verifies generic 500 responses for an injected defect. The generated SDK also calls the actual local Worker for health and rejects its defect response. Alchemy logs unexpected defects server-side and never echoes their details. Expected application errors must be declared in HttpApi schemas and use Effect's typed error channel; health has none.
- Root `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build` include the API. They require no Cloudflare credentials and execute no cloud operation.

Normal workspace installation patches TypeScript with the official Effect language service. The API enables blocking `floatingEffect` and `returnEffectInGen` diagnostics; simplification advice stays non-blocking. Tests compile each invalid fixture independently with the actual patched compiler and verify its named Effect diagnostic, then compile a valid control. Invalid fixtures are excluded from normal project typechecking, not from this regression check. Generated JSON is excluded from unsuitable style/lint checks; tests compare it with both the contract and the Worker's HTTP output.

## Cloud activation prerequisites

`alchemy.run.ts` owns the stack. The root package name supplies the product name: stack `${name}-api`, Worker `${name}-api-${stage}`. `src/worker.ts` composes the Effect service Layers; request handlers never import the deployment stack. Health requires no resource bindings; add real bindings through Alchemy's supported Effect Layers when a feature needs them.

Before any cloud command, select the intended personal Cloudflare account and credentials/profile using Alchemy's standard authentication, agree on Cloudflare state-store access/bootstrap and recovery, and supply secrets outside code. State bootstrap, first staging activation, execution policy and PR previews are deferred. Production is configuration only until explicitly authorized.

| Action                   | Command from repository root                        |
| ------------------------ | --------------------------------------------------- |
| Inspect staging changes  | `pnpm --filter @tstack/api plan --stage staging`    |
| Deploy staging           | `pnpm --filter @tstack/api deploy --stage staging`  |
| Delete staging resources | `pnpm --filter @tstack/api destroy --stage staging` |

The same configuration accepts `--stage production`, never `prod`. These commands target real Cloudflare resources and remote state, outside quality CI and Turbo caching. Even `plan` can write remote state infrastructure. No cloud command is part of install, local dev, build, tests or OpenAPI export.
