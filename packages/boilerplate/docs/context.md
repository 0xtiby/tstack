# Project context

## Starter scope

This repository is a customizable SaaS foundation, not a defined product domain. It includes an Effect HTTP API, a TanStack Start web application, an Expo native application, an Orval SDK, a local stdio MCP health tool, a commercial Astro site and public Nimbus documentation. Cloudflare is the only deployment target, managed through Alchemy `2.0.0-beta.87` with the Alchemy Better Auth integration: API/web Workers on workerd/nodejs_compat, D1, static website/docs and a native web→API service binding. Bun `1.4.4` is local development/tooling; local SQLite is a development fixture, not a self-hosting target. No Node-server, VM, Docker/Compose/Coolify, tunnel or SSH provisioning path is supported. Real deployment and recovery validation remain deferred. See [deployment](stack/deployment.md).

Email/password registration requires email-code verification before access. Passwordless email codes, code-based password recovery, optional GitHub/X OAuth, SIWE wallet access, session restoration, current-user profile and sign-out exist. Better Auth owns the protocol, OTP hashing/expiry and sessions. Web uses RainbowKit/Wagmi; Expo uses a native AppKit/Wagmi adaptation rather than DOM UI. Local development captures emails offline; deployed delivery is wired to Cloudflare Email Sending but requires domain onboarding and live acceptance. Real OAuth, wallet app callbacks, SecureStore and store distribution require separate configured device/provider validation. Account settings include name, private R2 avatar, verified email change, existing-password change and deletion subject to subscription cancellation and explicit remaining-access forfeiture.

Polar billing supports a versioned monthly/yearly subscription catalog, historical terms, web checkout/portal/history, verified webhooks and API entitlements. Native billing is read-only. The included offers are non-purchasable examples; real products, bindings and provider credentials require deliberate activation. One-time purchases and usage-based billing are outside this scope. Organizations, tenants, product projects and hosted authenticated MCP are not implemented. Do not infer product business rules from illustrative examples in documentation. Replace this context as real requirements are decided.

The static Astro commercial site includes configurable landing sections, shared plan display, consent-based unverified email capture through the API, a pre-launch page, a Git Markdown/MDX blog and build-time SEO. Capture creates no account or confirmation email. Pre-launch registration closure is independently enforced by the API for every new-user method while preserving existing sign-in. Public production pages are indexable only with a valid configured site origin; local, staging and preview builds are not.

## Vocabulary and ownership

- **Account**: the current authenticated user's safe profile returned by API `GET /me`; not a separate tenant or organization.
- **Authentication**: Better Auth protocol and session lifecycle; the API owns the server through the Alchemy integration and its environment's database. Browser and native official clients maintain independent device sessions.
- **System**: infrastructure availability, currently `GET /health` checking application database access; health is not proof of recovery or availability guarantees.
- **Feature**: a capability module owned by one application, not a shared backend implementation imported by clients.
- **SDK**: the generated business API contract consumer used across web, native and MCP. Auth protocol uses official Better Auth clients separately.
- **Deployment environment**: required stable `DEPLOY_NAME` project identity, explicit stage, Cloudflare account, state and D1/binding identities. Resource names use `<DEPLOY_NAME>-cloudflare-<stage>-<role>` consistently. Distinct applications need distinct project identities; stages isolate their environments. Changing names can create separate resources, not transfer data.
- **Technical docs**: this `docs/` directory for agents and developers. **Product docs**: public content in `apps/docs`; do not confuse their audiences.

The commercial site and public documentation belong to this SaaS when copied out. TStack's own commercial/documentation sites and tooling live outside this workspace and are not required at runtime or during installation.

## Sources of truth

- API feature schemas and `.api.ts` modules define the business HTTP contract; root `contract.ts` assembles it.
- OpenAPI and the Orval SDK are generated artifacts, not separately authored contracts.
- [Feature architecture](feature-architecture.md) defines application boundaries; [coding standards](coding-standards.md) defines naming and checks.
- [ADRs](adr/) record durable decisions; GitHub issues may specify work when this project uses GitHub. No issue tracker or credentials are configured by installing the harness.

UI and documentation are currently English. App-local typed dictionaries centralize first-party interface and email copy; they do not implement locale selection, negotiation, translated routes or an editorial translation pipeline. See [interface copy](i18n.md). Additional languages, navigation beyond the existing native screen, deployment domains, real commercial offers and production service objectives require separate requirements. The current strategy and lifecycle decisions are [ADRs 0004 and 0006](README.md#deployment-decisions); ADRs 0002, 0003 and 0005 preserve historical decisions. Installation authorizes no cloud operation, even plan/state bootstrap, migration, export or restore. SQLite→D1 is not an automatic/transparent migration. EAS and an MCP HTTP service remain separate scope. Domain modeling principles apply without a mandatory Domain layer or event sourcing.
