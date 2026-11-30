# Website

`@tstack/website` is your SaaS product's public commercial website, separate
from TStack's own website in the outer repository. It is static Astro with
customizable English copy, a responsive navigation, features, catalog pricing,
FAQ and registration calls to action. It does not read authentication sessions
or redirect signed-in visitors. There are no React islands or external fonts.

## Appearance

The shared header offers System (default), Light and Dark on the landing,
pre-launch and blog pages. Semantic CSS tokens cover content, capture inputs,
feedback and pricing. `src/lib/theme-init.js` runs inline in the head before paint,
follows system changes and synchronizes open tabs. Explicit choices persist in
this origin's `localStorage` as `ui-mode`; System removes the override, matching
Nimbus docs. Invalid/denied storage cannot prevent rendering; failed writes keep
the choice for the current page. Separate app origins store choices independently.
The docs app keeps its own native Nimbus implementation.

## Email capture

The reusable `src/components/email-capture.astro` is composed after features/proof and before pricing when `src/config/email-capture.ts` is enabled by an explicit `PUBLIC_API_URL`. With no API URL it renders no form and loads no Turnstile script. Configure public Turnstile site key/action/protection using `.env.example` locally; deployed values derive from `infra/project.ts`. Never expose a secret key in this app. API origins, allowlisted purpose/consent/version and server verification must match. See [simple email capture](../../docs/stack/email-capture.md) for exact props, local official test keys, protected production configuration, offline testing and limitations. This is unverified simple capture, without account creation or confirmation email.

## Development

Use Node.js 24 or later and the boilerplate's pinned pnpm version. Install
dependencies with `pnpm install` from the boilerplate root
(`packages/boilerplate` inside TStack), then run:

```sh
pnpm --filter @tstack/website dev
```

Development and preview use port 4323 so this site can run alongside TStack's
own site on 4321. The boilerplate's `pnpm dev` starts it automatically. Target
this application directly for checks:

```sh
pnpm --filter @tstack/website lint
pnpm --filter @tstack/website typecheck
pnpm --filter @tstack/website test
pnpm --filter @tstack/website build
pnpm --filter @tstack/website preview
```

Dev and preview use `--ignore-lock` to keep Astro in the foreground even in an
agent environment. Turbo or the orb service supervisor owns the process;
Astro must not detach into its own background daemon.

Linting uses the shared ESLint configuration and Astro's recommended rules.
Type checking uses Astro Check and the shared strict TypeScript configuration.
Vitest contract tests build isolated copies of this application and inspect the
generated public files. Builds run serially to keep memory use bounded.

## Customization

Edit `src/config/site.ts`, the local typed configuration, for branding, metadata,
links and section visibility. First-party interface and marketing copy lives in
`src/i18n/index.ts`; the configuration composes those values without duplicating
them. The default copy describes only the existing account and sign-in experience;
replace it with your actual product benefits before publishing. English is the
only supplied locale; there is no language selector, negotiation or translated
routing. See [interface copy](../../docs/i18n.md) before adding a typed locale.
Customize the metadata and social image described below.

- `features`, `pricing`, `faq` and `cta` each have an `enabled` flag. Disabling
  features or pricing also removes its built-in navigation link. Extra navigation
  links belong in `navigation`; provide real destinations.
- `proof.logos` and `proof.testimonials` are empty by default. Their sections
  render only with content. Add only real, approved customer content, not sample
  endorsements. Logo paths point to assets in `public/` and include dimensions
  and an accessible company name.
- Optional `links.docs`, `blog`, `supportEmail`, `privacy` and `terms` render only
  when configured. Blog and legal template routes are linked by default. The
  separate docs app needs its published URL before you link it here. There are
  no guessed domains or fabricated support addresses.
- `PUBLIC_APP_URL` selects the app origin at build time. Without it, local
  development uses the existing web app on port 3000. Set it to the actual app
  origin before publishing. Both registration CTAs use its real `/login` route:
  visitors select **New here? Create an account** in the unified authentication form. The
  site never invents a `/signup` route. You can override `links.signup` if your
  application later adds a dedicated registration page.

`src/layouts/site-layout.astro` owns the document, current metadata, skip link,
header and footer; its default slot holds page content. It accepts an optional
`config: SiteConfig` for other public pages. `src/pages/index.astro` composes the
homepage sections. Add future content components there, not inside the layout
or the pricing catalog. Shared presentation is in `src/styles/global.css`; the
site keeps the existing single light palette. Header and footer are standalone
Astro components using the same configuration.

Navigation and FAQ use native `details`/`summary`, including without JavaScript.
The small navigation script adds Escape with focus restoration, outside-click
and link dismissal, and closes the menu when returning to the desktop layout.
Focus indicators and reduced-motion preferences apply throughout.

## Legal templates

`/privacy` and `/terms-of-service` are explicit **replaceable templates for your
SaaS**, not TStack's own policy, legal advice or a compliance guarantee. They are
public static routes using the existing layout and SEO rules, including
production sitemap entries and preview/local noindex. The visible warning and
bracketed fields deliberately make unfinished content recognizable; they do not
prevent publication or indexation. Do not publish them unchanged.

- Edit `src/pages/privacy.astro` and `src/pages/terms-of-service.astro` for the
  actual product. `src/components/legal-document.astro` owns the shared template
  warning, date fields, page metadata and scoped legal typography; it does not
  change the shared header, footer or theme styles. Replace the dates and remove
  the warning only after review.
- Replace **every bracketed field**: operator legal identity, address and required
  registration details, product description, working privacy/legal/security
  contacts, intended audience, processing purposes and legal bases, provider
  roles, cookies/logs/device storage, transfer safeguards, retention and deletion
  rules, rights and withdrawal procedures, commercial terms, warranties,
  liability, dispute rules and change notices. A field is not an implemented
  process: establish the promised workflow before describing it. Obtain legal
  review for your users and jurisdictions, especially consumer rights.
- Keep the factual baseline aligned with your configuration: verified account
  authentication is distinct from **unverified simple email capture**. Capture
  stores the address and versioned consent metadata, creates no account and
  sends no confirmation or automatic campaign. Turnstile is optional anti-bot
  protection, not email verification. There is no capture unsubscribe endpoint,
  automatic expiry or account-deletion cascade; implement a working removal and
  withdrawal process before collecting real addresses. Any later marketing
  provider or campaign needs its own reviewed disclosures and operating process.
- Review the selected Cloudflare hosting/D1, private R2 avatars, transactional
  Cloudflare Email Sending, Polar billing and enabled identity providers. The
  templates do not invent analytics, data residency, retention periods, a
  jurisdiction, guaranteed email delivery or a blanket no-refund policy. Local
  authentication email capture is an offline developer tool, not a production
  email provider. Update text whenever integrations or data flows change.
- `site.links.privacy` and `site.links.terms` in `src/config/site.ts` control footer
  and cross-policy destinations; the capture form uses the same privacy link
  beside, not inside, its required purpose-specific consent label. Reading a
  privacy notice is not blanket consent or agreement to terms. You can point
  these links to your own reviewed policies. Removing a link does not remove the
  generated template route: delete or replace the route when retiring it, then
  rebuild. Wire the same published URLs into your app's auth UI separately;
  these pages do not add an acceptance checkbox, consent audit or backend gate.

The website contract suite checks the built legal routes, template markers,
footer/capture links, unique page metadata, production sitemap and preview/local
indexation behavior. Adapt the content-marker assertions when replacing the
templates with reviewed policies; keep the route, link and SEO checks.

## Pricing and deployment

`src/components/pricing.astro` displays the versioned `@tstack/billing` catalog, not a second price table. Its defaults are `PUBLIC_POLAR_ENVIRONMENT=sandbox` and optional `PUBLIC_APP_URL`; Cloudflare deployment supplies stage-specific values. Example prices are clearly labeled and are not purchasable. See the [catalog workflow](../../packages/billing/README.md) before replacing examples or changing prices; rebuild/deploy API, web and website together. The component does not own marketing copy, blog or lead capture.

- Replace the `Your SaaS` name, page title, description, favicon, and welcome
  copy with your own product branding before publishing.
- Place static assets in `public/`.
- The production build writes static files to `dist/`; serve that directory
  with any static host. No server adapter is required.
- Keep source, comments, documentation, and visible text in English.

## Pre-launch

`/pre-launch` is a separate static page, not a replacement for the homepage or a
deployment mode. It reuses the public layout and optional email capture without
reading a session. See [pre-launch configuration](pre-launch.md) for page copy,
consent, standalone builds and the independent server-side registration policy.

## Blog

The public blog at `/blog` uses Git-versioned Markdown/MDX through Astro Content
Collections, with six articles per page and the shared commercial-site layout.
Drafts have no generated route and never appear in lists. See [blog authoring](BLOG.md)
for the validated frontmatter, local covers, publication workflow, and contract
tests. Replace or delete the clearly labeled example article before publishing.

## SEO and indexation

`SiteLayout` delegates all page metadata to one `seo-head.astro` component. The
shared defaults are `site.metadata.title`, `description`, `image` and `imageAlt`.
For a public page, pass `config={{ ...site, metadata: { ...site.metadata,
title: 'Page title', description: 'Page description' } }}` to the same layout.
Do not add another title, description, canonical or social head in a page.
The replaceable `public/social.png` is a neutral 1200 × 630 starter image;
replace its branding together with `metadata.imageAlt` before publication.
Image paths resolve against the website origin, not the app origin. Published
articles pass their own title/description, local cover/alt (when present), and
calendar date/editorial author label; missing covers use the shared image.

The deployment source of truth remains `infra/project.ts`. Alchemy supplies
build-only `SITE_URL` from `topology(config).origins.website` and `DEPLOY_STAGE`
from `config.stage`; neither is inferred from a request hostname. Do not copy
domains into `site.ts` or expose any API/Turnstile/authentication secret here.
For a manual build, export those two values in the command environment (not
only an Astro `.env` file). `SITE_URL` must be the actual public HTTPS origin,
without credentials, a port, path, query or fragment. Local/IP origins and
reserved example domains are rejected; replace the example deployment domains
before attempting a production build. This is syntax/configuration validation,
not a DNS, domain-ownership or live deployment check.

- Only explicit `DEPLOY_STAGE=production` with a valid `SITE_URL` is indexable.
  All public routes, including `/pre-launch`, have self-canonical URLs and
  `index, follow`; the official `@astrojs/sitemap` integration emits their actual
  generated routes, including blog pagination, without drafts. URLs consistently
  omit trailing slashes except for the homepage. `robots.txt` advertises the
  absolute sitemap index.
- `staging`, manual `preview`, and an absent stage are `noindex, nofollow`, with
  `Disallow: /` and no sitemap output. An absent origin is allowed locally and
  emits no canonical, absolute social image or structured data rather than
  inventing an origin. Production without an origin and any invalid supplied
  origin fail the build. Turbo forwards all eight website build inputs in strict
  mode. This small static build is deliberately not cached: restoring cached
  files does not remove old routes or sitemaps absent from the restored build.
  Rebuilding lets Astro clean `dist/`, including pages that became drafts.
- Preview a non-production **build** with `DEPLOY_STAGE=preview`; `astro preview`
  serves existing files and cannot turn a production artifact into a noindex
  artifact. Never reuse a production `dist/` for a public staging/preview host.
- Robots directives and noindex are crawler hints, **not access control**.
  Use a separately approved access restriction for confidential previews.

Structured data is deliberately modest: set optional `site.identity.name` only
to your real public site name to enable `WebSite` JSON-LD. It is omitted by
default rather than claiming the scaffold is a real organization. Article
`BlogPosting` data uses the published content's actual metadata; an editorial
label does not invent a typed person, organization, profile URL, rating or review.
JSON-LD escapes `<` so content cannot terminate the script element. No search
engine rich-result eligibility or live crawler behavior is asserted.

The SEO contract suite inspects built HTML, robots and sitemap files for unique
metadata, absolute canonical/social URLs, per-page titles, article cover/fallback,
calendar dates, safe HTML/JSON-LD escaping, production/preview separation and the
absence of draft routes, public links and content. Fixtures never enter the
shipped collection. No analytics, Search Console or cloud calls are involved.
