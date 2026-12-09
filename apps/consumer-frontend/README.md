# Consumer frontend

A static Astro/Nimbus commercial-site template with example pricing, an MDX blog and documentation.

## Run locally

1. Follow the [workspace setup](../../README.md#setup).
2. Run `pnpm dev` from the repository root and open the address printed by Astro.
3. Run `pnpm build`, then `pnpm --filter @tstack/consumer-frontend preview` to inspect production output.

These commands run Astro directly. They do not load Alchemy, require Cloudflare credentials or access Cloudflare's control plane. Do not use `alchemy dev` for this static site.

`workerd` is a transitive dependency of Alchemy's local Worker emulator, not this app's Astro runtime. Its skipped pnpm install script does not block BIT-16's static development/build workflow; do not approve dependency scripts globally to silence that warning. Astro checks do not validate `workerd` or Cloudflare's asset routing: deployed routes, assets and 404 behavior are checked in BIT-17. If a later change introduces local Worker emulation, it must review the pinned install script and validate that runtime locally before enabling the new workflow.

## Routes

- `/`: product promise, features and calls to action.
- `/pricing/`: example plans; all actions open the getting-started guide, with no payments.
- `/blog/`: chronological MDX articles; feed at `/blog/rss.xml`.
- `/docs/`: Nimbus `guides` collection, including getting-started and customization guides. Only this section has the Nimbus-generated documentation navigation.

## Customize

- Edit `src/site.ts` for the name, assets and link destinations. Set `SITE_URL` at build time for canonical metadata, Nimbus, RSS and sitemap; the local default is `http://localhost:4321`. For example, `SITE_URL=https://your-site.example pnpm build` from the root. Turbo includes this value in the build cache key.
- Edit `src/i18n/en.ts` for English interface text, including page copy, navigation, metadata and accessibility labels. Components own markup; articles and guides stay in MDX. No translation package or language routing is installed.
- Edit `src/styles/site.css` for colors and `src/content/` for blog articles and guides.
- Replace `public/logo.svg` and `public/social.png`. Nimbus supplies the sitemap. Search is disabled.

## Quality checks

- `pnpm lint` checks JavaScript/TypeScript and Astro frontmatter, templates and client scripts.
- `pnpm format:check` includes Astro formatting.
- `pnpm typecheck` runs `astro check` and an explicit TypeScript check of `alchemy.run.ts`, reusing the root `tsconfig.base.json`.
- `pnpm build` generates seven example pages in `dist/`, which Turbo caches.
- `pnpm test` checks cloud-activation guards and builds temporary static output to verify the configured site URL across pages, Nimbus, RSS and sitemaps. Tests use an isolated home and block network access, treating optional npm update/telemetry requests as offline.

Run these commands from the repository root; see the [shared quality policy](../../README.md#quality-policy) for blocking errors and advisory warnings.

## Cloud preparation, not activation

`alchemy.run.ts` owns one `tstack-consumer-frontend` stack. It builds this app only and prepares an assets-only Worker named `tstack-consumer-frontend-staging` or `tstack-consumer-frontend-production`. No server handler, SSR, application secret, Alchemy Domain or custom domain is required. Asset routing preserves trailing slashes and returns 404 for missing files instead of an SPA fallback.

When copying this template, rename its package, stack and Worker prefix. A new package name alone does not isolate cloud resources.

The following commands are prepared for **later authorized cloud use**, not local verification:

| Action                | Command from repository root                                      |
| --------------------- | ----------------------------------------------------------------- |
| Inspect changes       | `pnpm --filter @tstack/consumer-frontend plan --stage staging`    |
| Deploy this site      | `pnpm --filter @tstack/consumer-frontend deploy --stage staging`  |
| Delete this app/stage | `pnpm --filter @tstack/consumer-frontend destroy --stage staging` |

These operations are deliberately blocked by default. [BIT-17](https://linear.app/bity-labs/issue/BIT-17) owns remote-state selection/bootstrap, access, manual-versus-CI execution, previews and the first staging deployment. Production configuration is prepared only; production activation needs separate approval. Commands are app-targeted pnpm scripts, outside Turbo caching and quality CI.

Before cloud execution under BIT-17:

1. Confirm the personal Cloudflare account and approve the backend and concrete operation. A shared Cloudflare state store is the prepared option, not a provisioned resource or final backend decision. Only after that approval, select it with `ALCHEMY_STATE_BACKEND=cloudflare`; change the state layer instead if a different backend is chosen.
2. Supply `CLOUDFLARE_ACCOUNT_ID` and an appropriately scoped `CLOUDFLARE_API_TOKEN` through approved secret storage into the process environment. This prepared path requires both and does not fall back to stored profiles. Keep secrets out of source, logs and conversations.
3. Supply this app/stage's public HTTPS `SITE_URL` in the same environment. Do not deploy the local or placeholder URL. Pass the intended stage explicitly; `prod`, developer defaults and `alchemy dev` are rejected.
4. Review permissions and state recovery before even running `plan`: pinned Alchemy can create or upgrade state infrastructure during planning. Local type/build checks do not prove a cloud plan, deployment or rollback.

Alchemy/provider `2.0.0-beta.87` and Effect/platform-node `4.2.1` are pinned together. Beta.88 currently conflicts with its distilled SDK's Effect peer range. The workspace pins the runtime's `unenv` dependency to the exact version required by its Cloudflare preset. Recheck compatibility together when upgrading.

Never delete shared state to clean up an app. After separately authorized disposable-stage cleanup, verify other apps/stages and the state service remain intact. Local `.alchemy/` state/artifacts are ignored; they are not a backup of remote state. No cloud activation or cleanup is part of BIT-16.
