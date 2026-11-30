# ESLint configuration

Shared flat ESLint configuration for TypeScript workspaces. Import the default array from `@tstack/eslint-config` in `eslint.config.js` and append framework-specific rules when required. Generated sources and build outputs are excluded; formatting belongs to Prettier.

## Deterministic baseline

Two local rules run on JS/TS source and, when the consumer supplies its Astro parser, Astro components:

- `tstack/source-filename` checks kebab-case basenames (including dot-separated roles such as `account.schema.test.ts`). Exceptions are Expo's root `App.tsx`, TanStack files under web `src/routes`, Astro files under website/docs `src/pages`, and an explicit list of checked-in upstream Nimbus component/layout paths in `apps/docs`. Tool filenames such as `vite.config.ts` already match. Existing generated/build ignores still apply. Directory names are not checked.
- `tstack/import-boundaries` checks import declarations, named/star re-exports and literal dynamic imports, including type-only declarations. Relative paths are normalized; `.js` ESM specifiers and TypeScript filenames share a source identity. Web's `@/` alias resolves to its `src/`. Feature directory imports mean their `index.ts` entry point; file existence and ambiguous resolution remain the compiler's responsibility.

The direct-edge invariants are:

1. Frontend imports into a different feature, including from routes/shared code, use its root/index, not private modules. Same-feature implementation access (including tests) remains legal.
2. Web/mobile/website/docs, MCP and handwritten SDK code cannot import `@tstack/api`, `@tstack/backend`, relative API/backend workspace paths, or the enumerated SQLite/SQL/database packages in the rule. SDK and official Better Auth clients remain legal outside generic primitives.
3. Web `src/components/ui` cannot import features, SDK/catalog/auth/Polar/wallet integration packages, or local `lib/auth*`, `session*`, `api*` or `billing*` modules. React/Radix, sibling primitives and `lib/utils` remain legal. This is a named integration boundary, not semantic detection of every possible business module.
4. Cross-feature API imports originating inside a feature use `.api`, `.schema`, `.handlers` or `.lifecycle` surfaces. Technical host/bootstrap/infra/auth composition outside features may import runtime implementations; no mandatory service/repository layers are imposed.
5. API `.api.ts`, `.schema.ts`, root `src/contract.ts` and shared `src/lib/http-errors.ts` import only local pure contract/schema surfaces or explicitly permitted Effect modules (`effect`, HTTP API, schema, Brand/Data/Option/Result). Runtime implementations, auth, databases and other external packages are rejected from these files. The external allowlist is deliberately conservative; `effect` itself remains allowed for `Schema` exports.

This is not a complete dependency graph, cycle checker, effect/side-effect proof or general TypeScript resolver. It does not follow transitive dependencies, other aliases, package export remapping, `require`, computed dynamic imports or TypeScript import-type expressions. Generated code is excluded. Naming a module `.schema.ts` does not prove that its code is pure. Nimbus's own app currently runs its upstream lint command rather than this ESLint config; the exceptions apply when the shared config is used there. Review, types and runtime tests still matter.

The standalone workspace complements these direct ESLint rules with `pnpm architecture:check`: dependency-cruiser for its resolved JS/TS graph and a filesystem structure checker. See [enforcement and coverage](../../docs/feature-architecture.md#deterministic-enforcement). Graph/structure regression suites run with `pnpm architecture:test` and `pnpm test`; this package's own tests remain dependency-free apart from ESLint and its parser.

## Tests

From the standalone workspace, run `pnpm --filter @tstack/eslint-config test` (also included by Turbo's `test` task). The dependency-free `node:test` suite runs the exported flat config through ESLint on valid/invalid virtual source paths, so it covers parser/config wiring as well as diagnostics. The suite uses the existing ESLint peer and TypeScript parser, with no new test library. Astro filenames are tested with JS fixture bodies; real Astro parsing belongs to consuming workspaces' existing `eslint-plugin-astro` configuration.
