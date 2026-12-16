# Web

A neutral React application with TanStack Start SSR, file-based Router, Query and Vitest. Interface copy lives in `src/i18n/en.ts`.

## Local development

Use the [workspace toolchain](../../README.md#setup). Build the SDK with `pnpm --filter @tstack/sdk build`, then copy `.env.example` to `.env` in this directory and set `VITE_API_URL` to the running API's absolute base URL. The same public URL must be reachable from SSR and the browser. Restart Vite after changing it; production builds embed it.

Run these commands from the repository root:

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

Feature structure, data loading and server boundaries follow the [web coding standards](../../docs/coding-standards.md#web).

## Authentication

The API owns Better Auth, verification and persisted sessions. The web uses `@tstack/sdk/auth` directly at `/api/auth`, without a proxy, server functions or Orval authentication endpoints. `/sign-up`, `/verify-email` and `/sign-in` lead to the protected SSR `/account` page. The email link returns to sign-in; verification does not create a browser session.

`/sign-in-code` provides passwordless sign-in and registration through the same API. Request a code, then enter its six digits within five minutes. Resends require one minute and invalidate the previous code. The page keeps the address and code in local form state, sanitizes the return destination and clears private caches before changing identity. Existing password sign-in remains available.

Set `VITE_API_URL` to the API root, such as `http://localhost:4101`, not its `/api/auth` path. Use the same hostname for both apps during HTTP development; cookies are shared across ports. The API must allow the web's exact origin in `CORS_ALLOWED_ORIGINS`. HTTP is a local-development exception only.

For HTTPS environments, configure the API's `BETTER_AUTH_URL`, `AUTH_COOKIE_DOMAIN`, `AUTH_COOKIE_PREFIX` and exact allowed web origin. Set the web's `VITE_AUTH_COOKIE_NAME` to the complete matching cookie name, including `__Secure-`, for example `__Secure-tstack-staging.session_token`. This is public metadata; never put a cookie value or secret in a `VITE_` variable. The fallback name is `tstack-local.session_token` on HTTP and `__Secure-tstack-local.session_token` on HTTPS.

Use disjoint environment domains, for example `.staging.example.com` and `.production.example.com`, and distinct prefixes. Both the app and API must be controlled subdomains within that environment's domain. The API sets `Secure`, `HttpOnly`, `SameSite=Lax` cookies. Do not broaden the production cookie domain to include staging or untrusted applications. Hosted DNS, TLS and cookie-domain behavior need separate deployment validation.

Each SSR request forwards only that cookie to the configured API, refuses redirects, preserves separate renewal `Set-Cookie` headers and serializes only the displayed user fields. HTML is `private, no-store`. Hydration reuses loader data without a second session request. Protected navigation and browser focus recheck the API; an API outage shows an error rather than redirecting to sign-in.

Logout, account changes and API 401s clear Query data and Router caches. An identity generation rejects responses started before logout. Cross-tab changes send only an opaque storage signal; storage-disabled browsers still recheck on focus and navigation. These controls protect presentation state; private API operations must still authorize every request.

Open `/sessions` from Account to inspect devices, identify the current session and revoke one device or all others. Session credentials remain in local component memory for native Better Auth revocation; they are never rendered or included in SSR data. A session older than 15 minutes needs a new sign-in before device management, even after rolling renewal.

`src/env.server.ts` exposes lazy runtime bindings typed with `Cloudflare.InferEnv<typeof Website>`. There are no application bindings yet, only Alchemy's static-asset binding. The plain Vite local workflow does not supply Cloudflare bindings.

## Cloudflare deployment

`alchemy.run.ts` owns one `Cloudflare.Website.Vite` resource. Alchemy builds the SSR Worker and static assets with its own Vite integration; do not add `@cloudflare/vite-plugin` or a separate Wrangler deployment. The root package name supplies the stack name `${name}-web`; the Worker adds `-${stage}`.

| Action          | Command from repository root                        |
| --------------- | --------------------------------------------------- |
| Inspect staging | `pnpm --filter @tstack/web plan --stage staging`    |
| Deploy staging  | `pnpm --filter @tstack/web deploy --stage staging`  |
| Delete staging  | `pnpm --filter @tstack/web destroy --stage staging` |

Replace `staging` with `production` only after separate production activation approval. Both stages use the same app-owned stack definition and distinct Worker names. These explicit commands use standard Alchemy authentication, providers and Cloudflare remote state, outside Turbo and quality CI. Before running them, configure the approved Cloudflare account, Alchemy profile/state access and any required secrets outside source control. Even `plan` can bootstrap or write remote state; deletion removes the selected app/stage.
