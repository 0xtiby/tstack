# Pre-launch page

`/pre-launch` is a dedicated static Astro route. It does not replace `/`, redirect
visitors, read a session, or require an API to render. The developer chooses which
entry point to expose. It has no pricing or purchase CTA, release date or countdown.

## Customize and build

- `src/config/site.ts` owns the shared brand, public layout and real optional
  footer destinations. The pre-launch page removes home-section navigation and
  signup links instead of advertising unavailable sections.
- `src/i18n/index.ts` owns this page's English title, description, copy, update
  heading and submit label, exposed through `src/config/pre-launch.ts`.
  It contains no product claims.
- `PUBLIC_APP_URL` optionally enables a real `/login` destination for existing
  accounts. Without it, this page has no app/sign-in link; it never falls back to
  a local development address.
- `src/config/email-capture.ts` owns capture configuration. This page reuses the
  `EmailCapture` component with source `pre-launch`, not a second implementation.
  Keep its purpose, consent label and version consistent with the API's allowed
  sources. The starter uses `updates-v1` / `Product updates` / `I agree to receive
product updates by email.` for both `website` and `pre-launch`.

Run `pnpm --filter @tstack/website build` from the standalone workspace root.
The page is built into `apps/website/dist/pre-launch/index.html`. It works as
static files without API/session access. Without a configured capture endpoint,
it displays an explicit unavailable message, no form and no Turnstile challenge.
With one, submissions need the deployed API and its configured Turnstile policy;
Astro does not persist submissions in D1 itself. There is no alternate storage,
account creation or confirmation campaign behind this page. A successful capture
is an unverified opt-in record, not a verified email address or created account.

## Close new account registration on the server

The route alone does **not** close registration. For a deployed stage, set
`project.stages.staging.preLaunch` or `project.stages.production.preLaunch` to
`true` in `infra/project.ts`. The existing API Worker receives that exact boolean
through its deployment configuration. Ordinary local Bun development uses
`PRE_LAUNCH=true` in `apps/api/.env`. Both default to `false`; setting the value
back to `false` restores normal registration. Apply configuration changes through
the existing separately approved release process. No URL, hostname or browser
flag decides the API policy. A rolling release may still have old Workers until
the new configuration has fully taken effect; this is not a database-wide kill
switch for already-running old code.

Better Auth's native password and emailOTP `disableSignUp` options refuse new
password/OTP accounts. Its native `databaseHooks.user.create.before` also refuses
every user insertion, including GitHub/X and first SIWE proof, before account
links or sessions are created. The server does not treat a matching OAuth email
as an existing identity or enable implicit account linking. Existing sessions,
verified password sign-in, existing OTP/OAuth/wallet sign-in and recovery remain
available. First mailbox proof for an unverified existing account retains Better
Auth's safe promotion: revoke unproven links/passwords and old sessions first.

Password signup returns native `EMAIL_PASSWORD_SIGN_UP_DISABLED`; OAuth callbacks
and SIWE creation return `SIGNUP_CLOSED`. Native OTP deliberately keeps generic
send acknowledgements (without sending mail to unknown addresses) and
`INVALID_OTP` on first-use sign-in instead of disclosing account existence. The
page states that new account registration is not open. No hand-written auth
protocol or session store is introduced. The policy does not close public
capture, profile, billing or other existing API capabilities and creates no new
migrations. Existing account authentication, consent, origin/CSRF, verification
and rate-limit policies still apply.
