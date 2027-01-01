# API

An Effect HttpApi running on a Cloudflare Worker. Better Auth handles email sign-in separately from the business OpenAPI contract.

## Local development

1. Follow the [workspace setup](../../README.md#setup).
2. Run `pnpm --filter @tstack/api dev` from the repository root.
3. At the address printed by Alchemy, request `/health` and inspect the REST contract at `/openapi.json`.
4. Connect a Streamable HTTP client to `/mcp` at the same address. Call `health` with `{}`. Both diagnostics return `{"status":"ok"}` without `API_URL`.

Alchemy dev uses local workerd providers and local state under `.alchemy/`, without Cloudflare credentials or profiles. The stack selects `localState()` only when `AlchemyContext.dev` is true. Other Alchemy commands retain their standard Cloudflare provider/state behavior.

`src/worker-config.ts` shares the compatibility date and flags between the Worker declaration, standalone build and runtime tests. Alchemy beta.87 supports dates through `2026-11-02`. Better Auth requires `nodejs_compat`.

Feature structure, contracts and Effect service boundaries follow the [API coding standards](../../docs/coding-standards.md#api).

## MCP

`POST /mcp` uses SDK v2 with `legacy: "stateless"`. Clients must accept both JSON and event streams for 2025 requests. Each request gets its own server and transport. There are no persistent sessions, standalone streams, resources or prompts. The public `health` tool calls the same Effect service as `GET /health`. Tools stay outside OpenAPI.

Clients may omit `Origin`. A present origin must match the endpoint's origin exactly, even if REST allows it. Other origins receive 403 before method checks. Unsupported methods receive 405 with `Allow: POST`.

The API tests run concurrent SDK clients against the bundled Worker. They check interruption and cleanup in the Effect Web handler, not a deployed network disconnect.

### Authorize a client locally

1. Configure [email sign-in](#local-email-sign-in). Use an HTTPS or loopback `BETTER_AUTH_URL` origin. Put the Expo Web origin first in `CORS_ALLOWED_ORIGINS` (otherwise the provider expects `/consent` on the API origin).
2. Point a PKCE client at `/mcp`. Discovery starts at `/.well-known/oauth-protected-resource/mcp`. Register a public client with its callback and request `read`, `write` or both. Request `offline_access` separately for refresh tokens.
3. Sign in on Web and choose permissions. Only `read` starts checked. `write` includes deletion. Denying returns `access_denied` to the registered callback.

Production registers only `health`. Run `pnpm --filter @tstack/api test` for the disposable protected tools and REST ownership check. The provider rotates refresh tokens without a reuse window. Rotation alone does not check current consent, so the Worker checks D1 before returning a token and again on protected calls. A withdrawn grant invalidates tokens containing it, even if a refresh raced the change. Access tokens target exactly `/mcp` and expire within 300 seconds.

If a standalone `${name}-mcp-${stage}` Worker exists, retain its stack state and configuration. After an authorized rollout, verify both diagnostics on the API Worker, switch clients to its `/mcp` URL and monitor the old endpoint. Keep the old Worker available for rollback until retirement is separately approved.

## Local email sign-in

Start the local Worker with a temporary signing secret. Set `BETTER_AUTH_URL` to the Worker origin if Alchemy uses a different port. Keep a stable secret outside the repository to retain sessions across restarts. Without the auth settings, the Worker still serves `/health` and returns 503 for auth.

```sh
BETTER_AUTH_SECRET="$(openssl rand -hex 32)" BETTER_AUTH_URL=http://localhost:1337 \
  EMAIL_FROM=login@example.com pnpm --filter @tstack/api dev
```

1. POST JSON `{"email":"reader@example.com","type":"sign-in"}` to `/api/auth/email-otp/send-verification-otp` with the Worker origin as `Origin`.
2. Read the simulated `.html` and `.txt` files under `apps/api/.alchemy/local/email/`. Keep codes and cookies out of logs. Local and CI bindings never deliver mail externally.
3. POST the same `email` and the six-digit `otp` as strings to `/api/auth/sign-in/email-otp`. Send the returned cookie to `GET /api/auth/get-session` to check the verified user. Codes expire after five minutes or three incorrect attempts.

Run `pnpm --filter @tstack/emails build` after changing an email template or English copy. Commit the generated templates so standalone builds need no React renderer.

### Verify permanent deletion

1. Put the Expo Web origin first in `CORS_ALLOWED_ORIGINS` so the email opens the app. With no configured origin, links use `BETTER_AUTH_URL`. Keep the fragment private.
2. Use a disposable account. Choose **My account → Delete account → Send deletion link**. Open the simulated link within 24 hours and sign in to the same account if prompted.
3. Choose **Permanently delete account**. Expect the sign-in screen. Register again with the same email and check that the account ID changed and the profile is empty.

## Native Apple sign-in

1. Enable Sign in with Apple for the iOS App ID. Set `IOS_BUNDLE_IDENTIFIER` on the Worker to the exact bundle ID of the signed app, without the team prefix. Leave it unset to disable native Apple sign-in. The Worker checks the Apple identity token against this audience, not a browser Services ID.
2. In Apple Developer, register the `EMAIL_FROM` address or sending domain under **Sign in with Apple for Email Communication**. Configure SPF or DKIM for the actual sender and check that forwarding is active on the test account.
3. On a signed iPhone build, choose **Hide My Email**, change the profile name, sign out and sign back in. Check the same ID and name. Use the relay address for email sign-in and request a deletion link from that account. Confirm both messages arrive in the forwarding inbox without completing deletion.

`pnpm --filter @tstack/api test` uses locally signed tokens, simulated Apple public keys and local email files. It cannot confirm Apple authorization or relay delivery. Never substitute a personal address for the relay.

## Apple browser sign-in

1. [Check Apple's prerequisites](https://developer.apple.com/documentation/signinwithapple/configuring-your-environment-for-sign-in-with-apple). The existing App Store app must use Sign in with Apple. Associate the Services ID and signing key with the same primary App ID as the iOS app so Apple returns the same subject.
2. Verify the Web and API domains with Apple. Register the exact HTTPS return URL `https://api.example.com/api/auth/callback/apple` using the API's `BETTER_AUTH_URL` origin. Put the Web app's exact origin first in `CORS_ALLOWED_ORIGINS`.
3. Keep `IOS_BUNDLE_IDENTIFIER` configured. Set `APPLE_SERVICES_ID`, `APPLE_TEAM_ID` and `APPLE_KEY_ID` on the Worker. Supply `APPLE_PRIVATE_KEY` as a server secret containing the multiline PKCS#8 `.p8` key. The Worker signs a five-minute client secret. Never put either secret in Expo settings.

## Schema changes

Apply `social-identity` before enabling Apple or Google. It enforces one account per provider and subject. If a preview database already contains duplicates, stop and verify ownership before reconciling them. The migration never deletes links.

Upgrade the CLI and app alongside the `stable-cli` migration. It moves grants and token references to the fixed client ID `cli`. Old clients and previously issued access tokens still identify the old client. Run `tstack auth login` again if needed. Changing only `displayName` requires no migration or new consent.

1. After changing Better Auth options, run `pnpm --filter @tstack/api auth:generate`. Never edit the generated schema directly.
2. Run `pnpm --filter @tstack/api db:generate --name change-name`. Review and commit the new SQL and snapshot alongside the schema. Drizzle Kit v1 generates the directory layout Alchemy accepts.
3. Restart Alchemy dev. Only Alchemy applies migrations to the stage's D1 database and records them in `__alchemy_migrations`. The standalone Miniflare script and tests use the same Alchemy migration engine on isolated local databases.

## Browser access (CORS)

Set `CORS_ALLOWED_ORIGINS` to a JSON array of exact browser origins (scheme, hostname and optional port), without paths or trailing slashes. Alchemy binds this environment variable to the Worker. For local development, replace the example with the origin printed by the web dev server:

```sh
CORS_ALLOWED_ORIGINS='["http://localhost:8081"]' pnpm --filter @tstack/api dev
```

- Missing configuration or `[]` grants no cross-origin browser access. CLI, MCP and native Expo calls still work. Expo Web only needs an allowed origin when it calls the API across origins.
- Wildcards, subdomain patterns, `null`, URLs with paths and malformed configuration are rejected. Origins must match exactly, including protocol and port; a subdomain is not implicitly allowed.
- `/api/auth/*` and `/account` allow credentialed `GET`/`POST` from configured origins. Serve the app and API on the same site so browsers can send the session cookie. Public routes allow `GET`/`HEAD` without credentials.
- `GET /account` returns only the signed-in user's ID and email. `POST /api/auth/sign-out` revokes the current session. Native clients use the `tstack-mobile://` scheme and SecureStore.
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
