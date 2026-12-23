# API

An Effect HttpApi running on a Cloudflare Worker, without storage or account bindings.

## Local development

1. Follow the [workspace setup](../../README.md#setup).
2. Run `pnpm --filter @tstack/api dev` from the repository root.
3. At the address printed by Alchemy, request `/health` and inspect the REST contract at `/openapi.json`.
4. Connect a Streamable HTTP client to `/mcp` at the same address. Call `health` with `{}`. Both diagnostics return `{"status":"ok"}` without `API_URL`.

Alchemy dev uses local workerd providers and local state under `.alchemy/`, without Cloudflare credentials or profiles. The stack selects `localState()` only when `AlchemyContext.dev` is true. Other Alchemy commands retain their standard Cloudflare provider/state behavior.

`src/worker-config.ts` shares the compatibility date and flags between the Worker declaration, standalone build and runtime tests. It pins the date to `2026-11-02`, the newest date supported by Alchemy beta.87's local runtime, so these entrypoints cannot drift. No Node compatibility flag is required.

Feature structure, contracts and Effect service boundaries follow the [API coding standards](../../docs/coding-standards.md#api).

## MCP

`POST /mcp` uses the official SDK's stateless Streamable HTTP transport with JSON responses. Each request gets its own server and transport. There are no persistent sessions, standalone streams, resources or prompts. The public `health` tool calls the same Effect service as `GET /health`. Tools stay outside OpenAPI.

Clients may omit `Origin`. A present origin must match the endpoint's origin exactly, even if REST allows it. Other origins receive 403 before method checks. Unsupported methods receive 405 with `Allow: POST`.

The API tests run concurrent SDK clients against the bundled Worker. They check interruption and cleanup in the Effect Web handler, not a deployed network disconnect.

If a standalone `${name}-mcp-${stage}` Worker exists, retain its stack state and configuration. After an authorized rollout, verify both diagnostics on the API Worker, switch clients to its `/mcp` URL and monitor the old endpoint. Keep the old Worker available for rollback until retirement is separately approved.

## Browser access (CORS)

Set `CORS_ALLOWED_ORIGINS` to a JSON array of exact browser origins (scheme, hostname and optional port), without paths or trailing slashes. Alchemy binds this environment variable to the Worker. For local development, replace the example with the origin printed by the web dev server:

```sh
CORS_ALLOWED_ORIGINS='["http://localhost:8081"]' pnpm --filter @tstack/api dev
```

- Missing configuration or `[]` grants no cross-origin browser access. CLI, MCP and native Expo calls still work. Expo Web only needs an allowed origin when it calls the API across origins. The [orb setup](../app/README.md#verify-web-in-a-linux-orb) uses a same-origin proxy.
- Wildcards, subdomain patterns, `null`, URLs with paths and malformed configuration are rejected. Origins must match exactly, including protocol and port; a subdomain is not implicitly allowed.
- The current read-only API permits `GET`/`HEAD` and the `Content-Type` request header, handles preflight requests and varies responses by `Origin`. Cross-origin credentials are disabled; revisit the policy when adding authentication or write endpoints.
- CORS controls browser access to responses, not caller authentication or authorization. Configure a separate allowlist for each environment before an authorized cloud activation.

## Checks and contract export

- `pnpm --filter @tstack/api build` bundles the real Effect Worker with Alchemy's Worker bundler into `dist/worker.js`. It does not evaluate the deployment stack or provision resources.
- `pnpm sdk:generate` deterministically exports `generated/openapi.json` from `src/api.ts`, then generates the private [SDK](../../packages/sdk/README.md). Commit both outputs after changing the contract; never edit them manually. `pnpm --filter @tstack/api openapi` remains available for exporting only the JSON.
- `pnpm --filter @tstack/api typecheck` checks Worker code with Workers types and tooling/stack code separately with Node types.
- `pnpm exec turbo run test --filter=@tstack/api` builds the SDK dependency, exercises the bundled Worker in Miniflare/workerd, checks SDK integration and the exported contract, and verifies generic 500 responses for an injected defect. Alchemy logs unexpected defects server-side and never echoes their details. Expected application errors must be declared in HttpApi schemas and use Effect's typed error channel.
- Root `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build` include the API. They require no Cloudflare credentials and execute no cloud operation.

Normal workspace installation patches TypeScript with the official Effect language service. The API enables blocking `floatingEffect` and `returnEffectInGen` diagnostics; simplification advice stays non-blocking. Tests compile each invalid fixture independently with the actual patched compiler and verify its named Effect diagnostic, then compile a valid control. Invalid fixtures are excluded from normal project typechecking, not from this regression check. Generated JSON is excluded from unsuitable style/lint checks; tests compare it with both the contract and the Worker's HTTP output.

## Cloud activation prerequisites

`alchemy.run.ts` owns the stack. The root package name supplies the product name: stack `${name}-api`, Worker `${name}-api-${stage}`. `src/worker.ts` composes the Effect service Layers; request handlers never import the deployment stack. Add resource bindings through Alchemy's supported Effect Layers when a feature needs them.

Before any cloud command, select the intended personal Cloudflare account and credentials/profile using Alchemy's standard authentication, agree on Cloudflare state-store access/bootstrap and recovery, and supply secrets outside code. State bootstrap, first staging activation, execution policy and PR previews are deferred. Production is configuration only until explicitly authorized.

| Action                   | Command from repository root                        |
| ------------------------ | --------------------------------------------------- |
| Inspect staging changes  | `pnpm --filter @tstack/api plan --stage staging`    |
| Deploy staging           | `pnpm --filter @tstack/api deploy --stage staging`  |
| Delete staging resources | `pnpm --filter @tstack/api destroy --stage staging` |

The same configuration accepts `--stage production`, never `prod`. These commands target real Cloudflare resources and remote state, outside quality CI and Turbo caching. Even `plan` can write remote state infrastructure. No cloud command is part of install, local dev, build, tests or OpenAPI export.
