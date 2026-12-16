# ADR 0001: API-owned identity on D1

## Status

Accepted for BIT-22. Cloud activation is deferred to BIT-17.

## Context

Better Auth 1.7.30 uses stateless verification JWTs and permits replay after verification. Drizzle's interactive transactions are incompatible with D1. Post-verification callbacks alone cannot guarantee one initial organization under concurrent requests or partial writes.

## Decision

- Mount Better Auth in the Effect API using `HttpEffect.fromWebHandler`. Clients never host an authentication backend.
- Pin Better Auth 1.7.30 and Drizzle ORM/Kit 1.0.0-rc.6. Alchemy beta.87 rejects Drizzle Kit 0.x migration layouts. Enable Worker Node compatibility and validate the compiled artifact in Miniflare.
- Keep the adapter's interactive transactions disabled. Use conditional SQL and D1 batches for atomic changes.
- Retry interrupted password registration only when the unverified identity has no credential, session or provisioned organization. Never replace an existing password during registration.
- Delete the current persisted session before native sign-out, which otherwise swallows storage errors. Report failure when durable revocation fails.
- Provision the initial organization and Owner membership in the same SQLite statement as first email verification, using triggers. A durable per-user marker prevents recreation on later email verification. Trigger failure rolls back the user write.
- Hash verification links and atomically consume their ledger entry before Better Auth verifies the JWT. A failed request after consumption needs a new link; it must never restore the consumed link.
- Enforce the per-address resend interval through a conditional persistent upsert. On delivery failure, remove only that attempt's reservation and link. Never log message bodies or tokens.
- Persist sessions for 30 days, renew after 24 hours and disable cookie session caching. Sensitive changes require authentication within 15 minutes, measured from session creation rather than renewal.
- Keep one append-only SQL history under `apps/api/drizzle`. Drizzle Kit generates schema changes; reviewed custom migrations own triggers. Alchemy owns migration application and bookkeeping. Do not alternate migration runners on an activated database.

## Consequences

Concurrent verification cannot create duplicate organizations. Verification replay fails rather than relying on Better Auth's idempotent success response. D1-specific invariants need runtime tests as well as schema review. Test-only mail capture is injected only by a separate Worker fixture and is absent from the production entrypoint.

Local checks do not establish hosted cookie scope, real email delivery, provider callbacks or native device correctness. Environment-specific cookie domains and prefixes must isolate staging from production. MCP delegation requires a separate reviewed decision under BIT-42; no private tool is enabled by this ADR.
