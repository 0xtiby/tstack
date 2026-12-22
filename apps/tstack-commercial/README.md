# TStack commercial

## Local development

Follow the [workspace setup](../../README.md#setup), then run `pnpm --filter @tstack/tstack-commercial dev`. Use `build` and `preview` on the same package for static production output. Root `lint`, `format:check`, `typecheck`, `test` and `build` include this app. No credentials or Cloudflare runtime are needed for these commands.

Set `SITE_URL` when building to configure canonical/social metadata, Nimbus, RSS and sitemap URLs. The local default is `http://localhost:4321`. Change identity and destinations in `src/site.ts`, interface copy in `src/i18n/en.ts`, and articles/guides/legal content in `src/content/`.

## Public routes

- `/` preserves the landing; `/home/` and `/landing/` redirect home.
- `/blog/` lists the three articles; `/blog/rss.xml` supplies their feed.
- `/docs/` is a minimal Nimbus entry point. Product documentation is being built.
- `/guide/stop-vibe-coding/` preserves the guide introduction without signup or email delivery.
- `/privacy/` and `/terms-of-service/` retain the published legal text, including references to legacy services. Review that policy text before activating this replacement site.
- `/pricing/` and `/choose-plan/` redirect to the public repository. No collection forms, checkout, authentication or backend services are included. The obsolete customer-login link is omitted. Docs links target this app's minimal entry point. Unknown routes return 404 locally.

## Cloud configuration

App-local `alchemy.run.ts` uses the same standard Alchemy stack and Cloudflare static-assets convention as `consumer-frontend`. The root package name supplies `${name}-commercial`; the Worker adds `-${stage}`.

From the root, use `pnpm --filter @tstack/tstack-commercial plan --stage staging`, `deploy --stage staging` or `destroy --stage staging`. Select `production` explicitly only after activation is approved. These commands use Alchemy authentication and Cloudflare remote state outside Turbo caching and quality CI. Even `plan` can write remote infrastructure.

Account access, secrets, remote-state bootstrap, automation and first staging deployment require separate activation approval. No remote plan, bootstrap or deployment was run for this port. Astro preview does not certify Cloudflare redirects, asset behavior or deployed 404 handling.
