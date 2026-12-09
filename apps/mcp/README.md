# MCP server

A stateless Streamable HTTP endpoint at `/mcp`, using the official TypeScript MCP SDK on Cloudflare Workers. It advertises no tools, resources or prompts. Unsupported discovery calls return the SDK's method-not-found error.

## Run locally

1. Follow the [workspace setup](../../README.md#setup).
2. Run `pnpm --filter @tstack/mcp dev`. Wrangler runs the Worker locally on loopback, without Cloudflare credentials or remote bindings.
3. Connect a Streamable HTTP MCP client to `http://127.0.0.1:8787/mcp`, or use [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector) in its proxy mode with that URL. Initialization returns empty capabilities; ping succeeds.

`pnpm --filter @tstack/mcp build` bundles the Worker into `dist/` with Wrangler's local dry run; it does not upload. `wrangler.jsonc` configures local development and packaging only. Alchemy owns cloud deployment.

## Quality checks

Root `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` include this app. Tests start the actual local Worker and connect the standard SDK client over HTTP, then exercise protocol errors and concurrent clients. Typechecking covers runtime and Alchemy separately.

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
