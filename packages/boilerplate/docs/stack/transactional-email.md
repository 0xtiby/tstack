# Transactional email

The API's `src/lib/auth-email.ts` presents Better Auth's existing email codes.
It returns one transport-neutral message with required `to`, `subject`, `text`
and `html` fields. The private local mailbox stores the complete message;
`infra/cloudflare-api.ts` forwards both bodies to Alchemy's native Cloudflare
Email Sending builder, adding the configured sender. There is no Resend,
second auth protocol, delivery queue or extra confirmation message for public
email capture.

## Branding and copy

Set `authEmailBrand.name` in that module to your application name. This single
identity is used in local and deployed mail, independently of frontend bundles.
Edit the common HTML shell's inline styles for your palette and layout; there
is intentionally no theme registry, asset host or new environment setting.
The default is a blue-accented card with a text wordmark, system fonts,
presentation tables and a readable, selectable code. It needs no images,
remote fonts, scripts, tracking pixels, external stylesheets or links.
Clients that strip decorative styles still receive the content; plain text is
always supplied as an alternative.

The API's `src/i18n/index.ts` keeps subjects and instructions together in
`messages.email.purposes` for all native purposes:

| Native purpose       | Subject                   | Action                          |
| -------------------- | ------------------------- | ------------------------------- |
| `sign-in`            | Your sign-in code         | Sign in to the account          |
| `email-verification` | Verify your email address | Prove ownership of this address |
| `forget-password`    | Reset your password       | Complete password recovery      |
| `change-email`       | Confirm your email change | Confirm the new address         |

`messages.email` also owns shared expiry, security, footer and interpolated code
copy. English is the only supplied locale; there is no locale negotiation or
dependency on browser language. See [interface copy](../i18n.md) for adding a typed
locale later. Keep translations at this presentation boundary, not in auth
protocol handlers. Branding stays in `authEmailBrand`, not the dictionary.

`authEmail({ email, otp, type }, { name })` also accepts an explicit identity for
previews/tests. Dynamic values, including brand name, recipient and code, are
escaped as HTML text (`&`, `<`, `>`, double and single quotes). Do not insert
untrusted raw HTML or move these values into styles, attributes, URLs or email
headers. Plain text retains literal text, not HTML entities. The recipient
address is never rewritten by the template; Better Auth validates real requests.

Better Auth still generates and hashes the six-digit code, expires it after
300 seconds, limits guesses to three, rotates resends and enforces database
rate limits and single use. The template neither creates nor validates codes.
Keep the human-readable five-minute copy aligned with native `expiresIn` if
deliberately changing that policy. Delivery is awaited; failures retain the
generic no-store 503 without message bodies, codes or provider details.

## Offline verification and private previews

From the standalone workspace root:

```sh
pnpm --filter @tstack/api test
pnpm --filter @tstack/api typecheck
pnpm --filter @tstack/api lint
pnpm infra:check
```

The template tests cover every purpose, a leading-zero code and adversarial
dynamic text. Real Bun/SQLite auth tests read private mailbox output for all
four purposes and consume the same codes through native endpoints. Local
workerd/D1 tests check HTML/text verification and sign-in output, hashed storage,
replay rejection and generic delivery failure. Only the outbound delivery
boundary is substituted; there is no live send.

For visual checks, render the public template with an invented code and
`example.test` recipient, then open the returned HTML locally. Inspect each
purpose, narrow layouts and hostile text with scripts/images that must remain
literal characters, not DOM elements. Never publish, screenshot, log or serve
a real mailbox message: HTML contains the same usable credential as plain text.
The local capture adapter retains exclusive mode-0600 files in a mode-0700
directory; remove messages privately after use. No automatic retention is added.

## Delivery and rendering limits

The sender is still `project.emailFrom` in `infra/project.ts`, with the existing
restricted Cloudflare Email Sending binding. No cloud operation or real sending
is authorized by these checks. Domain onboarding/authentication, recipient
permissions, provider limits, native binding acceptance and inbox delivery need
separately authorized validation. Provider acceptance does not prove inbox arrival.

Chromium previews and local workerd tests do not establish Gmail, Outlook,
Apple Mail, dark-mode transformations, spam filtering or multipart rendering
across real inbox clients. Validate the final brand and both alternatives with
the intended clients before launch. See the [auth guide](auth-guide.md#local-capture-versus-real-delivery)
and [infrastructure guide](../../infra/README.md) for provider setup and limits.
