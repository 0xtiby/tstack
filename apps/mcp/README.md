# MCP server

A stateless Streamable HTTP endpoint at `/mcp`, using Effect and the official TypeScript MCP SDK on Cloudflare Workers. It advertises no tools, resources or prompts. Unsupported discovery calls return the SDK's method-not-found error.

## Run locally

1. Follow the [workspace setup](../../README.md#setup).
2. Run `pnpm --filter @tstack/mcp dev`. Wrangler runs the Worker locally on loopback, without Cloudflare credentials or remote bindings.
3. Connect a Streamable HTTP MCP client to `http://127.0.0.1:8787/mcp`, or use [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector) in its proxy mode with that URL. Initialization returns empty capabilities; ping succeeds.

`pnpm --filter @tstack/mcp build` bundles the Worker into `dist/` with Wrangler's local dry run; it does not upload. `wrangler.jsonc` configures local development and packaging only. Alchemy owns cloud deployment.

## Quality checks

Root `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` include this app. Tests start the actual local Worker and connect the standard SDK client over HTTP, then exercise protocol errors, concurrent clients and an injected defect. In-process Web-handler tests check request-scope cleanup after body consumption and explicit cancellation; they do not simulate a deployed client's disconnect. Typechecking covers runtime and Alchemy separately.

Normal workspace installation patches TypeScript with the official Effect language service. Like the API, this app blocks `floatingEffect` and `returnEffectInGen` diagnostics while keeping advice non-blocking. Tests compile each invalid fixture independently with the patched compiler and check a valid control.

## Effect runtime

- `src/index.ts` connects Effect's Web HTTP handler to the Worker fetch entrypoint. `src/server.ts` owns HTTP routing and Origin checks.
- `src/mcp.service.ts` provides the `Mcp` service and its Layer. Its traced `Effect.fn` operation acquires a fresh SDK server in the request scope and closes it when that scope ends. The shared Layer holds no client or session state.
- The official MCP SDK owns transport, negotiation and protocol errors. Effect owns request execution, interruption and resource cleanup; it does not replace MCP with an Effect RPC or HttpApi protocol.
- Unexpected SDK promise rejections remain defects, are logged server-side and produce an empty 500 through Effect's HTTP boundary. Protocol errors retain the SDK's responses. Future recoverable application errors belong in the typed error channel; do not turn defects into expected failures or expose internal details to clients.

## Protocol and security

- Each request gets a new server and transport. No session IDs, event store or persistent resources exist.
- POST uses the SDK's JSON response mode; standalone GET streams and DELETE sessions are not offered (405).
- Requests without `Origin` support server-to-server clients. A present `Origin` must exactly match the endpoint's origin; cross-origin browser access, including `null`, is rejected with 403. No permissive CORS policy is installed.
- This empty endpoint has no authentication and grants no SaaS access. Before adding private operations, agree identity, token audience and permissions. Business calls must use the API's generated HTTP SDK; this app neither implements nor depends on that future SDK yet.

## Deployment

`alchemy.run.ts` declares one Worker, with no Domain or storage. The root package name supplies the technical prefix: stack `${name}-mcp`, Worker `${name}-mcp-${stage}`.

| Action                | Command from repository root                        |
| --------------------- | --------------------------------------------------- |
| Inspect changes       | `pnpm --filter @tstack/mcp plan --stage staging`    |
| Deploy this app       | `pnpm --filter @tstack/mcp deploy --stage staging`  |
| Delete this app/stage | `pnpm --filter @tstack/mcp destroy --stage staging` |

Use `--stage production` for the production configuration. Cloud commands use standard Alchemy credential/profile resolution and Cloudflare remote state, outside Turbo and quality CI. They require approved account access, token permissions, remote-state access/bootstrap and activation policy; even `plan` may write state infrastructure. Cloud activation, previews and deployed-client checks are deferred. Production requires separate approval. Local development, builds and tests require none of these cloud inputs.
