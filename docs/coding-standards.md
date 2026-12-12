# TStack Coding Standards

## Conventions

- Use the toolchain and workspace commands in the [root README](../README.md#setup). Keep app and package ownership boundaries intact.
- Follow the four [engineering doctrines](engineering/index.md), loading only the documents the task needs. Documentation and filename rules live in [AGENTS.md](../AGENTS.md).
- Keep feature code under `src/features/<feature>/` in API, web, mobile and MCP. Create only files the feature needs, not empty layers to complete a structure.
- Keep business rules and persistence in the API. Clients call the generated SDK directly and reuse its contract types; do not add forwarding query, service or hook modules. Extract local hooks for repeated or complex interaction logic; keep feature-specific form schemas and pure helpers near their use.
- Keep application-owned human-readable messages in each app's `src/i18n/en.ts`: UI copy, validation messages, metadata, accessibility labels, CLI help/errors and MCP tool descriptions/errors. Keep technical identifiers and machine-readable payloads in code. Display expected API failures as safe localized feedback, never raw upstream errors or response bodies.
- API contract changes regenerate OpenAPI and both SDK entrypoints together. Follow the [SDK procedure](../packages/sdk/README.md#change-the-api-and-sdk-together); never edit generated files manually.
- Ask before adding a runtime dependency and explain why existing tools do not cover the need. Ask before introducing an architecture layer outside the requested behavior.

## API

- Keep each feature's contract, HTTP adaptation and business behavior together: `<feature>.schema.ts` defines inputs/outputs, `<feature>.routes.ts` declares endpoints and expected HTTP errors, `<feature>.handler.ts` adapts requests to service calls, and `<feature>.service.ts` owns business invariants and its Effect Layer. Add persistence modules only when needed.
- Services do not depend on client applications. Declare expected failures in HttpApi schemas and Effect's typed error channel.
- `src/api.ts` assembles route groups and OpenAPI metadata; `src/server.ts` assembles handler Layers and the HTTP runtime. `src/worker.ts` provides service implementations; deployment composition stays in `alchemy.run.ts`, never imported by handlers.

## Web

- `src/routes/` owns URLs, parameter/search validation, loaders, metadata and pending/error boundaries. Keep route files focused on wiring pages and layouts. Use Router's typed links and navigation.
- `src/features/<feature>/pages/` owns page composition and its skeletons. Name page modules `<name>.page.tsx`. Feature components and feature-specific layouts live in the sibling `components/` directory; shared UI and application layouts belong in `src/components/`.
- Nested route layouts render children through `Outlet`. Use a pathless layout when the layout must not add a URL segment; keep visual layout composition in components.
- Default to route preloading and generated Suspense hooks for data required by a page. Await `queryClient.ensureQueryData` with generated options in the loader; pages and their components read the same generated cache keys directly. Start independent required queries together with `await Promise.all([...])`, not sequential awaits.
- The route's `pendingComponent` owns the page skeleton, and its own or an ancestor's `errorComponent` handles initial loading failures. Do not duplicate that skeleton in page-level pending branches or additional Suspense fallbacks for the same preloaded data.
- For secondary blocks that must load independently, use local Suspense and error boundaries. Use regular generated hooks for conditional queries (`enabled`) or explicit local loading/error states. Suspense does not handle mutation errors; keep those near the triggering form or action.
- Query owns API data, the URL owns shareable filters/pagination, and React owns local interface state. Include loader data dependencies in `loaderDeps` and query keys. Mutations call the SDK, then update or invalidate affected Query entries; invalidate Router too when its data or context changes. Keep existing content during background refreshes.
- Keep Start's built-in client/server entries and a QueryClient per `getRouter()` call. `setupRouterSsrQueryIntegration` owns the provider and hydration. The default `staleTime` is 30 seconds; override freshness per query when needed.
- Loaders also run in the browser; they are not a server-only boundary. Add server functions only for a concrete web-server requirement, not SDK wrappers. Keep runtime binding access in `src/env.server.ts` and server code; never expose secrets through browser imports, query data or public `VITE_` variables.

## Mobile

- `src/features/<feature>/screens/` owns screen composition, alongside the feature's `components/` directory. Name screen modules `<name>.screen.tsx`. `App.tsx` provides a stable QueryClient; screens call generated hooks directly and own their pending, success and error states. The current app has no routing, SSR loaders or query hydration.
- Read `process.env.EXPO_PUBLIC_API_URL` directly at startup so Expo can inline it; configure the SDK once. Missing or invalid configuration renders guidance without mounting query screens. Public Expo variables contain no secrets.
- Keep native defaults in `app.json` and app identity, environment inputs and plugins in `app.config.ts`. Rebuild after native configuration changes; do not edit generated native projects.

## CLI

- Keep `src/index.ts` limited to Commander setup and command registration. Command modules such as `src/health.ts` own configuration, plain SDK calls and output.
- Write successful command output to stdout and actionable errors to stderr with a nonzero exit status. Omit raw API payloads and configured URLs from errors; keep help/version independent of API configuration.
- Test observable behavior through source and compiled executables, using local HTTP fixtures for API calls.

## MCP

- `src/features/<feature>/<feature>.tool.ts` owns tool registration, input contracts and MCP results, calling the plain SDK. `src/mcp.service.ts` composes registrations on each request-scoped server; `src/server.ts` owns HTTP/protocol handling and `src/index.ts` owns runtime/configuration.
- Validate inputs at the tool boundary; the API owns business validation and permissions. Pass cancellation signals to SDK calls and return expected upstream failures as safe tool errors without payloads or configuration values.
- Configure one fixed API target from the Worker's `API_URL` binding at startup, never from tool input or per user/request. Without configuration, discovery still works and tools report failure.

## Validation

Run commands from the repository root. Use the affected workspace's scripts for a narrow check, then broaden validation for shared changes. The [quality policy](../README.md#quality-policy) defines root lint, formatting, type, test and build checks. Use its commands directly.

Local checks do not authorize cloud operations. Deployment and native build prerequisites stay in the relevant app docs.
