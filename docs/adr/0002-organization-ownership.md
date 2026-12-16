# ADR 0002: Canonical organization ownership on D1

## Status

Accepted for BIT-32. Cloud activation remains deferred.

## Context

Better Auth 1.7.30 creates an organization and its creator membership in separate adapter calls, permits multiple Owners, and authorizes updates before writing them. D1 cannot run its interactive transactions. Hooks and permission pre-reads alone cannot enforce atomic ownership or survive concurrent membership loss.

## Decision

- Keep the native Better Auth organization handlers and clients. Decorate the source Drizzle adapter with `transaction: false`; do not replace native operations with a second organization API.
- Treat `organization.owner_user_id` as canonical. An insert trigger creates exactly one Owner membership within the organization INSERT. SQL guards prevent its removal, demotion, movement or duplication, including primary-key collisions in `INSERT OR REPLACE` and `UPDATE OR REPLACE`. These checks do not depend on recursive delete triggers. A real role CHECK permits only `owner`, `admin` and `member`.
- Preserve `identity_provision` and append migrations that backfill existing personal organizations and replace their provisioning triggers. Do not edit applied migrations or provision a second personal organization during later verification.
- Wrap only the native create and update endpoint functions with `AsyncLocalStorage.run`, preserving their metadata. The source adapter uses this dispatch context for guarded SQL. A per-adapter WeakMap lets only that native create dispatch reuse its trigger-created Owner membership once. Neither mechanism is a lock or an authorization guarantee.
- Do not return an adapter override from `hooks.before`: Better Auth's HTTP `runWithAdapter` store takes precedence over that fallback in this version. Decorating the source factory also works for HTTP dispatch without importing private Better Auth context APIs or adding dependencies.
- Check the current persisted session, verification and permissions in the SQL statement that creates or renames an organization. Renames accept only a nonempty name of at most 100 characters and require current Owner/Admin membership. A lost membership makes the UPDATE affect no row.
- Require an explicit organization ID for organization reads, renames and preference changes. The active organization stored on the session is a preference only. Web URLs and query keys include the organization ID so two tabs do not silently follow each other's preference.
- Read `AUTH_ORGANIZATION_MODE` in the API, defaulting to `collaborative`. In `individual` mode, expose only the current user's personal organization and reject collaboration even through direct API requests. Web clients obtain that mode from authenticated `/api/auth/organization/configuration`.
- Keep native organization endpoints outside BIT-32 closed by default, including invitations, member changes, permission operations and deletion. The canonical-owner transfer trigger supports a later atomic ownership write, but no ownership-transfer endpoint is enabled here. BIT-33/34/35 must review these constraints before opening their operations.

## Consequences

Real Worker/D1 tests cover concurrent native creates, injected Owner insertion failure, context restoration after successful and failed dispatch, a membership removal immediately before UPDATE, role/ownership guards and a populated pre-BIT-32 migration upgrade. Web loaders reauthorize explicit contexts, discard organization cache entries after failed authorization and preserve 401 status for the shared identity reset.

The adapter decoration depends on Better Auth endpoint and adapter contracts. Upgrades must rerun those real HTTP checks. A session preference can become stale after membership loss; no business operation may authorize from it. SQL ownership guards deliberately constrain destructive account/member operations until those operations receive their own reviewed implementation. Local checks do not prove hosted migration execution, cookie domains or email delivery.
