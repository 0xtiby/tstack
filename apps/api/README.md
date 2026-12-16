# API

An Effect HttpApi running on a Cloudflare Worker. The API owns Better Auth identity, with Drizzle on D1 and a Cloudflare Email binding for verification mail.

## Local development

1. Follow the [workspace setup](../../README.md#setup).
2. Run `pnpm --filter @tstack/api dev` from the repository root.
3. Open `/openapi.json` at the address printed by Alchemy to inspect the Effect contract. See [authentication documentation](#authentication-documentation) for the separate Better Auth reference.

Alchemy dev uses local workerd providers and local state under `.alchemy/`, without Cloudflare credentials or profiles. The stack selects `localState()` only when `AlchemyContext.dev` is true. Other Alchemy commands retain their standard Cloudflare provider/state behavior.

`src/worker-config.ts` shares the compatibility date and flags between the Worker declaration, standalone build and runtime tests. It pins the date to `2026-11-02`, the newest date supported by Alchemy beta.87's local runtime, and enables `nodejs_compat` for Better Auth.

Feature structure, contracts and Effect service boundaries follow the [API coding standards](../../docs/coding-standards.md#api).

## Browser access (CORS)

Set `CORS_ALLOWED_ORIGINS` to a JSON array of exact browser origins (scheme, hostname and optional port), without paths or trailing slashes. Alchemy binds this environment variable to the Worker. For local development, replace the example with the origin printed by the web dev server:

```sh
CORS_ALLOWED_ORIGINS='["http://localhost:3000"]' pnpm --filter @tstack/api dev
```

- Missing configuration or `[]` grants no cross-origin browser access. Same-origin requests, SSR, CLI, MCP and native Expo calls still work; Expo Web requires an allowed origin.
- Wildcards, subdomain patterns, `null`, URLs with paths and malformed configuration are rejected. Origins must match exactly, including protocol and port; a subdomain is not implicitly allowed.
- Browser requests permit `GET`/`HEAD`/`POST`, the `Content-Type` request header and credentials for exact allowed origins. Preflight responses vary by `Origin`. Better Auth also checks trusted origins and CSRF on its own routes.
- CORS controls browser access to responses, not caller authentication or authorization. Configure a separate allowlist for each environment before an authorized cloud activation.

## Checks and contract export

- `pnpm --filter @tstack/api build` bundles the real Effect Worker with Alchemy's Worker bundler into `dist/worker.js`. It does not evaluate the deployment stack or provision resources.
- `pnpm sdk:generate` exports `generated/openapi.json` from `src/api.ts` and the separate `generated/auth-openapi.json` from the production auth configuration, then generates both Effect [SDK](../../packages/sdk/README.md) entrypoints. Commit the contracts and generated SDK together; never edit generated files manually. `pnpm --filter @tstack/api openapi` exports only Effect JSON; `pnpm --filter @tstack/api openapi:auth` exports only auth JSON.
- `pnpm --filter @tstack/api typecheck` checks Worker code with Workers types and tooling/stack code separately with Node types.
- `pnpm exec turbo run test --filter=@tstack/api` builds the SDK dependency, exercises the bundled Worker in Miniflare/workerd, checks SDK integration and the exported contract, and verifies generic 500 responses for an injected defect. Alchemy logs unexpected defects server-side and never echoes their details. Expected application errors must be declared in HttpApi schemas and use Effect's typed error channel.
- Root `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build` include the API. They require no Cloudflare credentials and execute no cloud operation.

Normal workspace installation patches TypeScript with the official Effect language service. The API enables blocking `floatingEffect` and `returnEffectInGen` diagnostics; simplification advice stays non-blocking. Tests compile each invalid fixture independently with the actual patched compiler and verify its named Effect diagnostic, then compile a valid control. Invalid fixtures are excluded from normal project typechecking, not from this regression check. Generated JSON is excluded from unsuitable style/lint checks; tests compare it with both the contract and the Worker's HTTP output.

## Passwordless email codes

- `POST /api/auth/email-otp/send-verification-otp` accepts `{ "email": "person@example.com", "type": "sign-in" }`. New and existing addresses receive the same success response. Delivery uses the API's Cloudflare Email binding.
- `POST /api/auth/sign-in/email-otp` accepts `{ "email": "person@example.com", "otp": "123456" }` and creates the normal persisted session cookie after verification. Codes contain six digits, expire at five minutes and stop working after three wrong guesses or one successful redemption. Only a hash is stored.
- Sends share the persistent per-address 60-second email throttle with verification links. The reservation happens before code rotation, so a rejected resend leaves the current code usable. An accepted resend invalidates the old code. Delivery failure returns 503 and releases that attempt for retry.
- Successful verification provisions a personal organization once. Verified accounts retain their credentials, sessions and memberships. For an unverified account, Better Auth invalidates unproven password/provider credentials and old sessions before granting access.
- OTP password-reset, email-change, verification and code-inspection endpoints are not mounted. Verification and recovery links keep their own policies. Use `emailOTPClient` from `@tstack/sdk/auth` for the passwordless client methods.

`test/auth-otp.test.ts` runs against the bundled test Worker with local mail capture and an opt-in controlled clock. These helpers are absent from the production Worker. It covers time/attempt boundaries, concurrent sends and redemption, replay, delivery failure and existing identities; it does not prove hosted email delivery or real OAuth providers.

## Authentication documentation

| Path                                 | Audience and contract                                               |
| ------------------------------------ | ------------------------------------------------------------------- |
| `/openapi.json`                      | Effect business API, including public Health. The only Orval input. |
| `/api/auth/open-api/generate-schema` | Better Auth JSON, separate from Effect and never used by Orval.     |
| `/api/auth/reference`                | Better Auth's Scalar HTML reference, with the auth schema embedded. |

The two auth documentation endpoints are unauthenticated when auth is configured. They share the `/api/auth/*` mount and return 503 with the rest of auth when required configuration/bindings are absent. Supply `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `IDENTITY_DB` and `EMAIL` through the API runtime; see `.env.example` for non-secret examples. Never place actual secrets in generated contracts.

The reference is a developer inspection and request tool, not an access-control boundary. Better Auth still enforces the configured authentication, origin and session rules on operations. Version 1.7.30 loads Scalar JavaScript from jsDelivr, so rendering the interactive page needs network access. Before an authorized hosted activation, explicitly review whether these public documentation paths should remain reachable or be restricted at the edge. CORS does not restrict non-browser callers.

Offline export needs no running server, migrated database, mail provider or cloud credentials. `scripts/auth-openapi.ts` uses `createAuth` with a reserved `https://auth.example.invalid` origin, an ephemeral secret and database/mail bindings that throw on I/O. It does not read deployment configuration or import test-only helpers. The exported schema matches the served schema except for the environment-specific `servers` URL. It documents Better Auth's metadata; it does not guarantee that every documented core operation is enabled or authorized in this application. Use Better Auth clients for auth rather than generating another SDK.

`test/auth-openapi.test.ts` checks credential-free deterministic export, ambient secret isolation, and the real bundled Worker's JSON/reference endpoints. It compares served and exported contracts, keeps Health separate and checks that test-helper routes are absent. These local workerd checks do not prove hosted provider, email delivery or Alchemy dev behavior.

## Identity persistence

Keep the reviewed SQL migration history under `drizzle/` append-only once reviewed or applied. Use `pnpm --filter @tstack/api db:generate` for Drizzle changes and reviewed custom migrations for D1-specific invariants. Alchemy owns migration application and bookkeeping; do not alternate migration runners on an activated database. See [ADR 0001](../../docs/adr/0001-identity-persistence.md) for migration ownership, verification-link consumption and exactly-once personal organization provisioning.

Sessions persist for 30 days and renew after 24 hours of activity. Cookie session caching is disabled. Better Auth's native session endpoints list and revoke devices; no Effect session endpoints duplicate them. The API requires authentication within 15 minutes for sensitive security mutations. Renewal extends expiry without changing the authentication time.

Cloud activation remains deferred to BIT-17. Local exports, bundles and Miniflare tests do not activate resources or validate remote migration application. Obtain separate authorization and complete the prerequisites below before any cloud command.

## Cloud activation prerequisites

`alchemy.run.ts` owns the stack. The root package name supplies the product name: stack `${name}-api`, Worker `${name}-api-${stage}`. `src/worker.ts` composes the Effect service Layers; request handlers never import the deployment stack. Add resource bindings through Alchemy's supported Effect Layers when a feature needs them.

Before any cloud command, select the intended personal Cloudflare account and credentials/profile using Alchemy's standard authentication, agree on Cloudflare state-store access/bootstrap and recovery, and supply secrets outside code. State bootstrap, first staging activation, execution policy and PR previews are deferred. Production is configuration only until explicitly authorized.

| Action                   | Command from repository root                        |
| ------------------------ | --------------------------------------------------- |
| Inspect staging changes  | `pnpm --filter @tstack/api plan --stage staging`    |
| Deploy staging           | `pnpm --filter @tstack/api deploy --stage staging`  |
| Delete staging resources | `pnpm --filter @tstack/api destroy --stage staging` |

The same configuration accepts `--stage production`, never `prod`. These commands target real Cloudflare resources and remote state, outside quality CI and Turbo caching. Even `plan` can write remote state infrastructure. No cloud command is part of install, local dev, build, tests or OpenAPI export.
