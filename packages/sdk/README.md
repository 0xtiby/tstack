# SDK

Private workspace package with Orval 8.52.0 business clients generated from the Effect API's committed OpenAPI contract and a separate official Better Auth client entrypoint. No npm publication, React dependency on the plain client or Effect runtime.

## Use the SDK

Add `"@tstack/sdk": "workspace:*"` to a consuming app's dependencies, then run `pnpm install`. Apps importing the React Query entrypoint also need React and `@tanstack/react-query` v5; these are optional peers so CLI/MCP consumers do not need them.

Build the package with `pnpm --filter @tstack/sdk build` before starting an app directly. Root `pnpm build`, `pnpm typecheck` and `pnpm test` build workspace dependencies through Turbo.

Configure one API target at application startup, before creating query options or making requests:

```ts
import { configureSdk, healthGetHealth } from "@tstack/sdk";

configureSdk(apiUrl); // A string read and checked by the consuming app.
const response = await healthGetHealth();
console.log(response.status, response.data.status);
```

The URL must be absolute HTTP(S), without a query or fragment. A path prefix is allowed; trailing slashes are removed. There is no implicit localhost or production target.

| Consumer                | Read the value in the app                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| CLI / Node              | `process.env.TSTACK_API_URL`, at runtime                                                   |
| Web / Vite              | `import.meta.env.VITE_API_URL`, injected at build time                                     |
| Expo                    | `process.env.EXPO_PUBLIC_API_URL`, with direct dot notation in app code, injected by Metro |
| MCP / Cloudflare Worker | An app-owned runtime binding, such as `env.API_URL`                                        |

The SDK never reads these environment variables itself. Vite and Expo values are public bundle contents, not secrets. Expo does not inline variables inside `node_modules`. Web server-only bindings remain separate from browser configuration; the plain Vite dev server does not provide Cloudflare bindings.

Configuration is shared by both entrypoints in each JS runtime. Keep the target fixed while requests run; never reconfigure this process-wide value per SSR request or user. Clear app-owned Query caches if deliberately switching targets.

## React Query

```ts
import { useHealthGetHealth } from "@tstack/sdk/react-query";

// Inside a component under the app's existing Query provider:
const health = useHealthGetHealth();
console.log(health.data?.data.status);
```

For Router loaders and prefetching, use the same generated options with the app's QueryClient:

```ts
import { getHealthGetHealthQueryOptions } from "@tstack/sdk/react-query";

await queryClient.ensureQueryData(getHealthGetHealthQueryOptions());
```

Orval generates request functions, query keys, options and hooks, not a QueryClient or provider. Web owns its per-router SSR QueryClient; mobile owns its application provider.

Suspense hooks and options are generated too: `useHealthGetHealthSuspense` and `getHealthGetHealthSuspenseQueryOptions`. Use them for screens whose route preloads the query. The regular and Suspense variants share the same generated key; regular hooks remain suitable for components that handle their own initial loading state.

## Responses and errors

- Keep Orval's native `{ data, status, headers }` success response. Types follow the API's declared statuses and schemas.
- Both generated outputs enable the native `forceSuccessResponse: true` option. Non-2xx responses reject with an `Error` carrying `status` and parsed `info`, so React Query enters its error state and applies the app's retry policy. An empty error body produces `info: {}`; an unparseable error body records a parsing `cause` instead.
- Network, cancellation and success-body parsing errors also reject; they do not necessarily have HTTP `status` or `info` fields.
- Runtime schema validation remains off. The current health endpoint declares no application errors, so its generated React Query error payload is `unknown`; narrow errors before using them. Future typed business errors must first exist in the Effect API contract. Generated clients implement no auth token storage, refresh or bearer flow.

## Authentication uses a separate contract

The API publishes the Better Auth [reference and JSON schema](../../apps/api/README.md#authentication-documentation) separately from `/openapi.json`. Use Better Auth clients for authentication. Do not feed the auth schema into Orval, merge it with Effect, or generate a second authentication SDK. Both Orval entries in `orval.config.ts` read only `apps/api/generated/openapi.json`; `@tstack/sdk` remains the React-free plain business client and `@tstack/sdk/react-query` remains its React Query counterpart.

`@tstack/sdk/auth` re-exports `createAuthClient` and `emailOTPClient` from pinned Better Auth 1.7.30. They are independent of `configureSdk`, React and Orval. The API is the only authentication backend; its session endpoints are not duplicated in the business contract.

```ts
import { createAuthClient, emailOTPClient } from "@tstack/sdk/auth";

const auth = createAuthClient({
  baseURL: "https://api.staging.example.com/api/auth",
  plugins: [emailOTPClient()],
  fetchOptions: { credentials: "include" },
});
const { data, error } = await auth.getSession();
```

The OTP plugin adds `auth.emailOtp.sendVerificationOtp({ email, type: "sign-in" })` and `auth.signIn.emailOtp({ email, otp })`. Only these OTP operations are mounted by the API; plugin types do not enable the other upstream routes. See the [API code policy](../../apps/api/README.md#passwordless-email-codes).

Always pass the explicit API auth URL. Better Auth owns the method signatures, error results and cookie transport. SSR consumers must create request-scoped clients, forward only the configured session cookie, preserve separate response `Set-Cookie` values and omit session credentials from serialized data. See the [web integration](../../apps/web/README.md#authentication) for environment isolation and cache handling.

## Change the API and SDK together

1. Change the API's Effect routes and schemas.
2. Run `pnpm sdk:generate` from the root. It exports the Effect and auth contracts locally, then generates both SDK entrypoints from Effect only. It needs no server, credentials or deployment. Auth configuration/plugin changes use the same command; its offline origin is a reserved placeholder, not a deployment target.
3. Commit `apps/api/generated/openapi.json`, `apps/api/generated/auth-openapi.json` and `packages/sdk/src/generated/**` with the feature. Never edit generated files manually.
4. Run `pnpm typecheck`, `pnpm test` and `pnpm build` to check affected consumers. Use `pnpm exec turbo run test --filter=@tstack/sdk --filter=@tstack/api` for the focused SDK/API tests.

`pnpm sdk:check` regenerates and fails when Git reports changed, added or deleted contract/SDK files, including untracked files. Run it from a clean checkout after committing generated output. Quality CI runs this uncached check before the normal lint, type, test and build checks. Builds consume committed source; they do not silently regenerate it. Orval is pinned in the workspace lockfile.

This aligns the SDK with the API contract in the same repository revision. It does not establish compatibility with an older deployed API; deployment order and backward-compatible contract changes remain separate concerns.
