# TStack Coding Standards

## Conventions

- Use the toolchain and workspace commands in the [root README](../README.md#setup). Keep app and package ownership boundaries intact.
- Follow the four [engineering doctrines](engineering/index.md), loading only the documents the task needs. Documentation and filename rules live in [AGENTS.md](../AGENTS.md).
- Keep feature code under `src/features/<feature>/` in the API and universal app. Create only files the feature needs, not empty layers to complete a structure.
- Keep business rules and persistence in the API. Clients call the generated SDK directly and reuse its contract types; do not add forwarding query, service or hook modules. Extract local hooks for repeated or complex interaction logic; keep feature-specific form schemas and pure helpers near their use.
- Keep application-owned human-readable messages in each app's `src/i18n/en.ts`: UI copy, validation messages, metadata, accessibility labels, CLI help/errors and MCP tool descriptions/errors. Keep technical identifiers and machine-readable payloads in code. Display expected API failures as safe localized feedback, never raw upstream errors or response bodies.
- API contract changes regenerate OpenAPI and both SDK entrypoints together. Follow the [SDK procedure](../packages/sdk/README.md#change-the-api-and-sdk-together); never edit generated files manually.
- Ask before adding a runtime dependency and explain why existing tools do not cover the need. Ask before introducing an architecture layer outside the requested behavior.

## API

- Keep each feature's contract, HTTP adaptation and business behavior together: `<feature>.schema.ts` defines inputs/outputs, `<feature>.routes.ts` declares endpoints and expected HTTP errors, `<feature>.handler.ts` adapts requests to service calls, and `<feature>.service.ts` owns business invariants and its Effect Layer. Add persistence modules only when needed.
- Services do not depend on client applications. Declare expected failures in HttpApi schemas and Effect's typed error channel.
- `src/api.ts` assembles route groups and OpenAPI metadata; `src/server.ts` assembles handler Layers and the HTTP runtime. `src/worker.ts` provides service implementations; deployment composition stays in `alchemy.run.ts`, never imported by handlers.

## Universal app

- In `apps/app`, `@/` resolves to `src/`. Keep Expo Router routes, parameters and navigation layouts in `src/app/`. Use typed links and delegate screen composition to `src/features/<feature>/screens/<name>.screen.tsx`. Keep feature components in the sibling `components/` directory.
- Share screens and React Native components across iOS, Android and Web. Adapt Uniwind layouts to available width (`md` at 768 px, `lg` at 1024 px). Use platform variants only for different interactions or capabilities.
- Keep UI primitives in `src/components/ui/` and shared compositions in `src/components/`. As needed, put reusable hooks in `src/hooks/`, library setup in `src/lib/`, React contexts in `src/providers/` and shared style tokens in `src/styles/`.
- The root layout provides a stable TanStack Query client. Screens call generated SDK hooks directly and own accessible pending, success and error states. Follow the [Health screen](../apps/app/src/features/health/screens/health.screen.tsx). After mutations, update or invalidate affected queries.
- Keep shareable state in route parameters and local interaction state in React. Web uses a static SPA without server loaders or query hydration. Preserve direct navigation and refreshes as described in [ADR 0001](adr/0001-use-expo-for-ios-android-and-web.md).
- Read `process.env.EXPO_PUBLIC_API_URL` directly so Expo can inline it; configure the SDK once. If configuration is missing or invalid, show guidance instead of issuing a request. Public Expo variables contain no secrets.
- Keep native defaults in `app.json` and app identity, environment inputs and plugins in `app.config.ts`. Rebuild after native configuration changes; do not edit generated native projects.

## CLI

- Keep `src/index.ts` limited to Commander setup and command registration. Command modules such as `src/health.ts` own configuration, plain SDK calls and output.
- Write successful command output to stdout and actionable errors to stderr with a nonzero exit status. Omit raw API payloads and configured URLs from errors; keep help/version independent of API configuration.
- Test observable behavior through source and compiled executables, using local HTTP fixtures for API calls.

## MCP

- In `apps/api`, optional `src/features/<feature>/<feature>.tool.ts` files register tools, validate inputs and format results. Call the feature's Effect service directly with the tool's cancellation signal. Keep business validation and permissions in the service and return safe tool errors.
- `src/mcp.service.ts` registers tools on a fresh server per request. `src/server.ts` routes `/mcp` to `src/mcp.handler.ts` before REST CORS. Keep tools out of the REST contract and generated SDK.

## Validation

Run commands from the repository root. Use the affected workspace's scripts for a narrow check, then broaden validation for shared changes. The [quality policy](../README.md#quality-policy) defines root lint, formatting, type, test and build checks. Use its commands directly.

Local checks do not authorize cloud operations. Deployment and native build prerequisites stay in the relevant app docs.
