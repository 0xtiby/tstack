# Simple email capture

The commercial website can collect **unverified** email addresses with explicit consent. There is no account, confirmation email, double opt-in, provider audience, campaign or administration screen. This feature does not establish legal compliance. The product owner must review the purpose, consent wording, retention/deletion process and any required legal information before enabling it; no placeholder legal links are rendered.

## Contract and persistence

Effect owns `POST /public/email-captures`; `pnpm generate` exports OpenAPI and the Orval `captureEmail` SDK function. The payload is `{ email, consent: true, source, consentVersion, turnstileToken? }`. Success is always `{ accepted: true }`, including duplicate submissions. Nothing indicates whether the address already existed. No cookies are needed or sent by the component.

Canonical migration `apps/api/migrations/0003_email_capture.sql` adds `email_captures` and a single-row quota. Existing auth/billing migrations remain untouched. The primary key is normalized email + source + consent version. Concurrent duplicates do not overwrite the first timestamp or consent evidence. Source, version, purpose and consent text come from the **server allowlist**, never an arbitrary client provenance/referrer. Addresses are lowercase and `verified` is constrained to 0. No IP, fingerprint, user agent or Turnstile token is persisted. Auth/account deletion does not imply deletion of a separate captured contact; define an operator retention/deletion process before production use.

The default allowlist in `email-capture.config.ts` contains `website` and `pre-launch`, both with `updates-v1`, purpose `Product updates`, consent `I agree to receive product updates by email.` Customize these defaults and the public `apps/website/src/config/email-capture.ts` together; increment the version when the meaning changes. Alternatively set API `EMAIL_CAPTURE_SOURCES` to a JSON object keyed by allowed source, each containing `consentVersion`, `purpose`, `consentText`. A stale/unknown form receives 400, never silently different consent.

## Component and composition

Import `EmailCapture` from `src/components/email-capture.astro` and `{ emailCapture }` from `src/config/email-capture`. Compose only when `emailCapture.enabled`:

```astro
{emailCapture.enabled && (
  <EmailCapture id="website-updates" source="website" {...emailCapture} />
)}
```

`id` must be unique on the page; `source` is `website` or `pre-launch`. Props: `apiUrl`, `consentVersion`, `purpose`, `consentLabel`, optional `heading`, `submitLabel`, `turnstile: { siteKey, action? }`. Omitting `turnstile` deliberately disables the client challenge and must match the explicit server disabled mode. The form has required email/unchecked consent, labeled controls, native validation, live status, busy/disabled submission and focus on server result. There is only one submit button: Turnstile uses `interaction-only` appearance and automatic challenge retries/refresh, not a separate security retry control. If no token is ready, a submit waits up to two minutes for verification (including any required interaction); failure shows an accessible error and leaves the same button available for another attempt. Each submission attempt discards its token, even after a network failure, and refreshes it in the background. Obtaining a fresh token never automatically resends the email. Email and consent are validated again after a pending challenge. No JS means no submission, not a fake success.

With no `PUBLIC_API_URL`, the composition renders no form and loads no challenge. An activated protected form with a missing site key is visibly unavailable and disabled, not silently unprotected. There is no alternative storage backend when the API is absent.

## Local configuration

Copy each application's `.env.example` locally. Set website `PUBLIC_API_URL=http://localhost:4000`; API `EMAIL_CAPTURE_ORIGIN=http://localhost:4323`. Exact scheme/host/port must match the browser, including when using a portal. Run the real API and Astro with their documented pnpm dev commands. The authenticated web origin remains separate (`WEB_ORIGIN`); the commercial origin is only allowed on the capture route, not auth/account/billing. Native clients retain their existing auth behavior.

Turnstile modes are explicit:

- `managed` (default): API requires a project-owned secret, expected hostname and action; website requires its public site key. Missing configuration returns 503, and Siteverify failures never insert a contact.
- `test`: **local Bun/test fixtures only**, using official dummy keys. Set both API `EMAIL_CAPTURE_PROTECTION=test` and website `PUBLIC_EMAIL_CAPTURE_PROTECTION=test`; public site key `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA` always pass. Secret `2x0000000000000000000000000000000AA` rejects; `3x0000000000000000000000000000000AA` returns timeout/duplicate. Public failing visible key: `2x00000000000000000000AB`. Test Siteverify returns `example.com` and **no action**; only this explicit local mode uses those semantics. Deployed Workers reject test mode and dummy secrets; build stage rejects test mode/dummy public keys.
- `disabled`: deliberately disable protection on **both** sides for an explicitly unprotected local/product configuration. It is not selected automatically on an error or missing key.

Official test keys still call the external Cloudflare widget/Siteverify service. They are not an offline provider emulator and are not evidence of real bot protection. Offline integration tests intercept the exact Siteverify endpoint in Miniflare; no real provider calls occur. Browser evidence must distinguish an intercepted challenge from external Turnstile acceptance.

## Production and deployment

Configure the `emailCapture` export in `infra/project.ts`: stage-specific **public** site keys, `managed` protection, action, quota. API/website origins and expected hostname derive from the existing topology, never a second domain configuration. Supply stage-specific `TURNSTILE_SECRET_KEY` securely for Alchemy; the API receives a redacted Worker secret binding, never a public build variable. Website build receives `PUBLIC_API_URL`, public key/action/protection and the deployment's `SITE_URL`/`DEPLOY_STAGE`. Defaults without keys stay unavailable, not unprotected. No remote widget is provisioned here: the operator must separately configure a project widget's hostname restrictions and obtain approval before external operations. Avoid production widgets allowing localhost.

Server-side Siteverify is mandatory for every protected attempt. It uses only the official HTTPS endpoint, an 8-second timeout, token maximum 2048 and exact configured hostname/action checks. Expired/rejected/mismatched challenges return 422; internal errors, malformed responses, invalid secret or provider/network failure return 503. No provider error details/secrets are exposed. A retry requires a fresh challenge; there is no hidden provider retry with a spent token. Tokens expire after 300 seconds and are intended for single use; Cloudflare documents eventual reuse detection, so this is not an assertion of strongly consistent replay prevention.

Payloads are bounded to 8 KiB. The persistent SQL quota admits at most `EMAIL_CAPTURE_LIMIT` valid-origin/form attempts (default 30) per shared 60-second window, **before** Siteverify. Atomic conditional UPSERT handles concurrent isolates. Rejections still consume attempts. Client `CF-Connecting-IP`, `X-Forwarded-For` and email/source changes cannot choose a fresh bucket. This deliberately global, privacy-minimal limit works the same in local Bun and workerd/D1. It can deny legitimate users during abuse; it is not a per-user/IP quota or full DDoS/WAF protection. Tune it for traffic and consider separately approved edge controls when needed. Only one bounded row is retained; expired windows reset on the next attempt. 429 asks users to wait a minute.

## Offline checks and limits

From the standalone root:

```sh
pnpm --filter @tstack/api exec vitest run tests/email-capture.test.ts tests/email-capture-d1.test.ts
pnpm --filter @tstack/api typecheck
pnpm --filter @tstack/website typecheck
pnpm --filter @tstack/website build
pnpm generate
pnpm infra:check
```

These cover real Bun SQLite, real workerd/D1, validation/consent, duplicate races, quota/header spoofing, origin/CORS isolation, missing configuration, challenge missing/rejection/expiry/mismatch and intercepted provider failure with no insert. Local tests/builds authorize no provider call, email, widget creation, cloud operation or deployment. Real external challenge acceptance, domain restrictions and production bindings require separately authorized live verification.

Official references: [server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), [testing keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/), [widget configuration/callbacks](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/widget-configurations/).
