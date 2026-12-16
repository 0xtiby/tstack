# MCP server

A stateless Streamable HTTP endpoint at `/mcp`, using Effect and the official TypeScript MCP SDK on Cloudflare Workers. Tools call the API through the generated HTTP SDK. It advertises no resources or prompts.

## Run locally

1. Follow the [workspace setup](../../README.md#setup).
2. Build the SDK with `pnpm --filter @tstack/sdk build`, then run `pnpm --filter @tstack/mcp dev`. Set `API_URL` in `wrangler.jsonc` or pass `--var API_URL:<api-base-url>` to target an API. Wrangler runs locally without Cloudflare credentials or remote bindings.
3. Connect a Streamable HTTP MCP client to `http://127.0.0.1:8787/mcp`, or use [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector) in its proxy mode with that URL.

`pnpm --filter @tstack/mcp build` bundles the Worker into `dist/` with Wrangler's local dry run; it does not upload. `wrangler.jsonc` configures local development and packaging only. Alchemy owns cloud deployment.

## Quality checks

Root `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` include this app. Run its checks with `pnpm --filter @tstack/mcp test`, `typecheck`, `lint` and `build`. Tests start the actual local Worker and official SDK clients over HTTP against a local Node HTTP API fixture. They do not exercise the real API Worker or OAuth. In-process Web-handler tests cover request-scope cleanup and upstream cancellation. Typechecking covers runtime and Alchemy separately.

Normal workspace installation patches TypeScript with the official Effect language service. Like the API, this app blocks `floatingEffect` and `returnEffectInGen` diagnostics while keeping advice non-blocking. Tests compile each invalid fixture independently with the patched compiler and check a valid control.

Tool structure, SDK usage and API configuration boundaries follow the [MCP coding standards](../../docs/coding-standards.md#mcp).

After changing local bindings, regenerate their types with `pnpm --filter @tstack/mcp exec wrangler types src/generated/worker-env.d.ts --include-runtime false --strict-vars false` from the root; never edit generated declarations manually.

## Effect runtime

- `src/index.ts` connects Effect's Web HTTP handler to the Worker fetch entrypoint. `src/server.ts` owns HTTP routing and Origin checks.
- `src/mcp.service.ts` provides the `Mcp` service and its Layer. Its traced `Effect.fn` operation acquires a fresh SDK server and HTTP handler in the request scope and closes both when that scope ends. The shared Layer holds no client or session state.
- The official MCP SDK owns transport, negotiation and protocol errors. Effect owns request execution, interruption and resource cleanup; it does not replace MCP with an Effect RPC or HttpApi protocol.
- Unexpected Effect defects are logged server-side and produce an empty 500 through Effect's HTTP boundary. SDK-handled errors retain the SDK's responses. Future recoverable application errors belong in the typed error channel; do not expose internal details to clients.

## Protocol and security

- Each request gets a new server and transport. No session IDs, event store or persistent resources exist.
- `createMcpHandler` serves protocol `2026-07-28` with its default automatic JSON/SSE response mode. Explicit `legacy: "stateless"` also serves 2025 clients using the SDK's `WebStandardStreamableHTTPServerTransport`. Legacy POST responses now use SSE rather than the previous JSON-only mode. Official clients accept both; JSON-only consumers must update. Standalone GET streams and DELETE sessions remain unavailable (405).
- Requests without `Origin` support server-to-server clients. A present `Origin` must exactly match the endpoint's origin; cross-origin browser access, including `null`, is rejected with 403. No permissive CORS policy is installed.
- `health` stays public. Its only API target is the startup `API_URL` binding. Tool arguments cannot override it, and incoming bearer tokens and cookies are not forwarded. Missing configuration leaves discovery available and returns a safe tool error.
- MCP owns no auth backend. The API remains the sole identity and business authority. Protected-resource metadata, issuer discovery, registered OAuth clients, audience checks, grant revocation, delegation and private tools await BIT-40 and human approval under BIT-42. No anonymous DCR is enabled.

## Tested compatibility (BIT-42)

The server and v2 test client are pinned to official `@modelcontextprotocol/server` and `@modelcontextprotocol/client` **2.3.1**, including core 2.3.1 in the lockfile. This is the published pair used by the Better Auth 1.7.30 reference, avoiding an unnecessary move to 2.5.0. `@modelcontextprotocol/sdk` 1.32.2 remains a **test-only** dependency to exercise the existing client; production imports use v2 exclusively. The Worker uses the CSP-safe CF Worker JSON Schema validator, not runtime code generation.

Executed locally on 2026-12-16 with Node 24.23.0, pnpm 10.28.1 and Wrangler 4.172.1/workerd, without cloud credentials or deployment:

| Client / request                                   | Negotiation                                         | Executed result                                                                                                       |
| -------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Official client 2.3.1, pinned mode                 | `server/discover`, `2026-07-28`                     | Discovery, list tools, public Health pass                                                                             |
| Official client 2.3.1, auto mode                   | `server/discover`, `2026-07-28`                     | Same, with the negotiated era/version asserted                                                                        |
| Official client 2.3.1, legacy mode                 | `initialize`, `2025-11-25`                          | Discovery and public Health pass                                                                                      |
| Official SDK client 1.32.2                         | `initialize`, `2025-11-25`                          | Discovery, ping, Health and absent resource/prompt methods pass                                                       |
| Raw legacy requests                                | `2025-03-26`, `2025-06-18`, `2025-11-25`            | Initialize and ping pass concurrently; unknown initialize revision falls back to `2025-11-25`                         |
| Twelve mixed official clients                      | v1, v2 legacy, v2 modern                            | Concurrent Health/discovery pass, without sessions, credential forwarding or API target overrides                     |
| Invalid HTTP / protocol requests                   | Both eras                                           | Origin, route/method, malformed JSON, legacy Accept/content-type/version, modern envelope/header mismatch checks pass |
| Official v2 clients, both eras                     | Cancellation on local Worker                        | Caller rejects and an independent Health call still succeeds                                                          |
| Official v2 clients through the Effect Web handler | Explicit incoming `Request.signal` abort, both eras | Real upstream HTTP connection closes; removing the tool's SDK signal makes both tests fail                            |

Additional controls passed: safe upstream errors, missing `API_URL` on both profiles, 202 notifications, Effect scope cleanup after body consumption/interruption and sanitized defects. The API is a fixture in this matrix, not an authorization proof.

Source inspection and temporary local Worker controls confirm that merely replacing imports while retaining `new McpServer` plus the old-style transport does **not** enable 2026: pinned negotiation fails while the v1 client succeeds. With `createMcpHandler`, `legacy: "reject"` passes modern negotiation but rejects the v1 client with HTTP 400 / `-32022`. The shipped `stateless` profile passes both. Invalid JSON-RPC shapes now use `-32600` rather than v1's `-32700`; envelope/header failures use the v2 SDK's structured diagnostics. HTTP rejection and payload sanitization remain tested.

### Cancellation and compatibility limits

- Legacy cancellation is a separate `notifications/cancelled` POST. A stateless server cannot locate another request from that notification. Client-side rejection does not prove upstream interruption, on either SDK generation.
- The modern SDK aborts its per-request HTTP exchange. In the local Wrangler disconnect experiment, the upstream fixture connection did not close within two seconds for either profile. End-to-end network disconnect propagation is therefore **not established**. Explicit incoming Request abort does close the upstream through the real Effect/MCP/HTTP SDK path on both profiles.
- No Inspector, third-party client, deployed Worker, proxy disconnect, cross-origin browser or persistent subscription compatibility is claimed. Cloud activation remains deferred.
- CIMD is not installed or activated. `@better-auth/cimd/node` requires DNS/IP pinning; Worker `fetch` alone does not establish equivalent SSRF protection. Do not bypass those checks or substitute anonymous DCR. A Worker-compatible proof and review remain prerequisites.

## Rollback

Revert the MCP migration commit in the global v2 PR, resolving the lockfile without dropping other slices. The pre-migration MCP baseline is `ec0b32e77dbc8238d09dfd5fbde70f0974fe2963`. If preparing a selective rollback before any later MCP work, restore only this app and regenerate the lockfile:

```sh
git restore --source=ec0b32e77dbc8238d09dfd5fbde70f0974fe2963 -- apps/mcp
pnpm install --lockfile-only
pnpm install --frozen-lockfile
pnpm --filter @tstack/sdk build
pnpm --filter @tstack/mcp test
pnpm --filter @tstack/mcp typecheck
pnpm --filter @tstack/mcp build
```

Review and commit that rollback separately. It restores v1.32.2, 2025 negotiation and JSON-only POST responses, and removes 2026 support. No storage, grant or cloud migration needs reversal. Deploying any rollback requires separate authorization.

## Deployment

`alchemy.run.ts` declares one Worker, with no Domain or storage. The root package name supplies the technical prefix: stack `${name}-mcp`, Worker `${name}-mcp-${stage}`. Cloud API binding configuration remains deferred with activation.

| Action                | Command from repository root                        |
| --------------------- | --------------------------------------------------- |
| Inspect changes       | `pnpm --filter @tstack/mcp plan --stage staging`    |
| Deploy this app       | `pnpm --filter @tstack/mcp deploy --stage staging`  |
| Delete this app/stage | `pnpm --filter @tstack/mcp destroy --stage staging` |

Use `--stage production` for the production configuration. Cloud commands use standard Alchemy credential/profile resolution and Cloudflare remote state, outside Turbo and quality CI. They require approved account access, token permissions, remote-state access/bootstrap and activation policy; even `plan` may write state infrastructure. Cloud activation, previews and deployed-client checks are deferred. Production requires separate approval. Local development, builds and tests require none of these cloud inputs.
