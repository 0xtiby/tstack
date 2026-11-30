# Feature architecture

The API, web and native applications organize behavior under `src/features/<feature-name>`. Routes, entry points and shared technical integrations compose these modules. See [ADR 0001](adr/0001-feature-architecture.md) for the decision and [coding standards](coding-standards.md) for naming.

## Existing capabilities

- API `features/system` owns health; `features/account` owns the current-user profile and private avatars; `features/billing` owns subscriptions, checkout, portal, history, entitlements, webhooks and the account-deletion billing policy; `features/email-capture` owns consented public email capture, challenge verification and quota admission. Public contract entry points are `<feature>.api.ts`, schemas are `<feature>.schema.ts`, and runtime handlers are `<feature>.handlers.ts`.
- Web `features/authentication` owns `AuthForm`; `features/account` owns `AccountScreen` and account settings; `features/billing` owns `BillingPanel`; `features/system` owns `ApiStatus`. Each exposes client-safe components through `index.ts`.
- Native `features/authentication` owns `AuthScreen`; `features/account` owns native account settings; `features/billing` owns the read-only subscription summary. Each exposes its UI through `index.ts` without importing DOM components. Shared native presentation remains in native `src/components`.
- MCP `src/tools/api-health.tool.ts` adapts the SDK health call to the MCP protocol; `server.ts` registers tools and `main.ts` starts stdio.

Create only the files a capability needs. Small API features have schema, contract and handler files, not empty `services`, `models`, `repositories` or `queries` folders. Frontend component groups can use `components/` or `screens/`. Split further only when navigation or ownership benefits.

## Dependency boundaries

- Root API `contract.ts` imports only feature contracts/schemas and shared pure error schemas. It must remain importable without secrets, HTTP startup, Better Auth runtime or SQLite. `server.ts` composes runtime handlers; `main.ts` supplies process configuration and layers.
- API auth composition owns one Better Auth service/layer through the Alchemy integration; database composition owns Bun SQLite development fixtures and deployed D1 adapters; `src/lib/http-errors.ts` holds shared transport errors. Canonical ordered business SQL stays together in `apps/api/migrations` from the workspace root; Better Auth owns auth table migrations. Preserve legacy `effect_sql_migrations` and checksummed `__alchemy_migrations` histories where present and reject edited applied SQL. SQLite→D1 requires explicit migration review, not a transparent switch. Storage is a technical integration, not a business feature. See [ADR 0006](adr/0006-cloudflare-only.md).
- An API service may use injected Effect SQL directly. Introduce a separate repository only when persistence complexity or alternative implementations justify it. Add an Effect service/layer for business behavior when handlers would otherwise contain substantial policy; `/health` needs none.
- Web/native UI imports another feature through its `index.ts`, not `components/*` internals. API composition uses explicit `.api.ts` and `.handlers.ts` surfaces so importing a contract never starts its implementation. Do not build a universal barrel mixing server code and client components.
- Shared request authentication and origin checks belong in `src/lib/auth-access.ts`, not in the account feature. Shared transport errors belong in the pure `src/lib/http-errors.ts` module. Feature handlers use this access boundary before calling business services; services receive the authenticated identity or origin as explicit inputs rather than reading HTTP request context.
- `features/billing/billing.lifecycle.ts` is the narrow public runtime surface for account-deletion eligibility. Auth composition imports that policy rather than the billing service collection. It preserves the native Better Auth password/fresh-session checks and explicit remaining-access confirmation. Other services remain private to their feature; host/infrastructure composition may supply their technical layers.
- Web server bridges, browser/native Better Auth clients and transport configuration stay outside business features in `src/lib`. Route modules do session guards, loaders, metadata and UI composition; they do not access business SQL.
- Cross-application business communication uses the SDK. Shared domain terminology does not justify importing an API service, a web React component or the API's schema classes into Expo.
- Preserve domain modeling principles where actual rules require them; no mandatory `Domain` package, aggregate layer, event sourcing or domain-event pipeline is imposed on small capabilities.
- Put generic web primitives in `src/components/ui` and reusable browser components in `src/components`. Put feature-specific UI in its feature. Keep native and DOM catalogs independent.

Content-only Astro/Nimbus apps retain framework/content-driven organization. Do not create empty feature directories in them or rename upstream scaffold components. Generated SDK code stays in `packages/sdk/src/generated` and TanStack's route tree stays generated.

## Deterministic enforcement

Features stay inside their owning app, not in one package per feature. Run `pnpm architecture:check` alongside `pnpm lint`; both are included in `pnpm check` and standalone CI. TStack's parent CI exports the entire starter outside its checkout and runs the same checks there.

- `pnpm architecture:graph` uses pinned dependency-cruiser rules in `.dependency-cruiser.cjs`. It discovers `apps/*/src` and `packages/*/src`, plus Expo's `App.tsx`, follows resolved local imports/re-exports and checks unresolved imports, runtime module cycles, transitive application/backend/database isolation, and transitive paths from API contracts/schemas to non-contract API source. The direct auth-to-billing bridge may import only `billing.lifecycle.ts`. Installed third-party modules are resolved but not traversed; the database package list is explicit.
- `scripts/graph-resolver.cjs` uses dependency-cruiser's resolver hook, not a webpack build. The nearest app/package tsconfig resolves aliases, so web and docs `@/` paths stay independent; package `exports` and `.js`-to-TypeScript references are resolved. Exact framework virtual modules `astro:content`, `astro:config/server` and `virtual:nimbus/config` are exempt from unresolved-import errors, not arbitrary virtual names. Recheck resolver coverage when introducing new aliases or runtime export conditions.
- Module cycles containing a type-only edge are allowed because they are not runtime cycles. Independently, `scripts/check-graph.mjs` aggregates direct feature-to-feature edges across all their files and rejects circular feature dependencies, including type-only edges. Technical composition such as the combined API contract is not a feature edge; this aggregation does not infer feature relationships hidden behind shared helpers. Transitive module boundary checks remain separate.
- `pnpm architecture:structure` inventories real files, including untracked source, without Git. It checks custom directory kebab-case, same-directory source subjects for tests/stories, and root public surfaces for existing web/native (`index.ts`) and API (`.api.ts`, `.schema.ts`, `.handlers.ts`) features. It requires neither service/repository layers nor feature packages. It checks presence, not the semantic safety of exports.
- Router-specific directory syntax and Nimbus's existing social-font directory are explicit exceptions. Assembled API/MCP/SDK suites under `tests/` and the two website build suites are exempt from test colocation. Generated SDK/route trees, dependencies, build/cache outputs, copied harness/docs, public assets, migrations and symlink targets are outside the structure inventory; empty directories are not checked.

`pnpm architecture:test` exercises both checkers on valid and invalid fixtures, including an exported filesystem with no Git. It also runs through `pnpm test`. The graph scans supported JS/TS modules, including generated client/route modules reached by imports, **not Astro component bodies**; website Astro direct imports use ESLint and Nimbus docs retain their upstream lint/build. No static check proves semantic purity, correct business ownership, computed dynamic imports or native runtime behavior.

Keep these checks required in the target repository's GitHub branch rules if merges must be blocked: TStack's `boilerplate` job or the extracted starter's `check` job, alongside the repository's other required checks. Committing workflows does not configure those shared GitHub protections; setting them requires operator approval. Local hooks are optional feedback, not an enforcement boundary.

## Relationship to the former Next.js starter

| Former convention                           | Current owner                                                                                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| App Router pages and layouts                | TanStack `src/routes`, `__root.tsx` and pathless layouts; Astro `src/pages` for commercial content.                      |
| RSC queries and server actions              | API contracts/handlers/services consumed through the generated SDK; route loaders orchestrate reads.                     |
| Request-aware server helpers                | TanStack `.functions.ts` bridges and `.server.ts` implementations, not a second business API.                            |
| Zod schemas and duplicated transport models | Effect schemas and inferred generated SDK types; separate models only for distinct domain representations.               |
| Feature `index.ts` and narrow server API    | Client-safe web/native `index.ts`; explicit API contract/schema/handler and lifecycle surfaces.                          |
| Account settings under `settings`           | The `account` capability in each consuming app.                                                                          |
| `newsletter` and `features/blog`            | API `email-capture` plus the Astro website's capture/content modules; capture is not a verified newsletter subscription. |
| Central `locales`                           | Each app's own typed `src/i18n/index.ts`; English-only until locale selection is implemented.                            |

Feature ownership survives the framework change, but Next.js directives, mandatory action/query folders and Prisma-specific layering do not. The TStack parent sites and the SaaS sites have different audiences; the standalone workspace must not import its parent's tooling, source or dictionaries.

## Adding a capability

The following names illustrate a future **Projects** capability; no Projects endpoint, migration, screen or MCP tool is implemented by this scaffold.

1. Define API `features/projects/project.schema.ts` and public `projects.api.ts`, compose the group in `contract.ts`, and implement `projects.handlers.ts`. If the use case needs business policy, add `projects.service.ts` and a behavioral `projects.service.test.ts`. A persistence change gets the next global migration; a trivial handler does not require a repository.
2. Run `pnpm generate`; consume resulting functions/models from `@tstack/sdk` and generated hooks from `@tstack/sdk/react`. Do not hand-create SDK DTOs.
3. Add web `features/projects/components/project-list.tsx` and `create-project-form.tsx` with an explicit public `index.ts`. Colocate `.test.tsx` and `.stories.tsx` where they cover real behavior/states. A thin `_authenticated.projects.tsx` route would map to `/projects`.
4. Use a TanStack loader for read orchestration and generated SDK mutations for writes. Add `projects.functions.ts` only if SSR needs a request-aware web-server bridge. Avoid wrapping an SDK method just to satisfy the folder structure.
5. Add an independent native `features/projects/screens/project-list-screen.tsx`, Jest tests and native stories only if the feature is needed on mobile. Do not add a navigation framework without navigation requirements.
6. A future `list-projects.tool.ts` would use the SDK, not SQLite. Design authenticated MCP access before exposing private user operations; the current stdio server has only public health access.

The same module owns its feature-specific validation and business terminology. Each app's `src/i18n/index.ts` owns its first-party interface copy in a typed English dictionary, grouped by capability. Consumers import messages directly; there is no shared translation package or localization framework. Keep business catalog/configuration values and protocol messages in their existing owners. See [interface copy](i18n.md) for the English-only scope and how to add a typed locale later.
