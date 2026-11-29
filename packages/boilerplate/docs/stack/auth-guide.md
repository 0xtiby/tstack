# Authentication boundaries

The API owns one Better Auth service through `@alchemy.run/better-auth` at `2.0.0-beta.87`, composed with Effect as recorded in [ADR 0006](../adr/0006-cloudflare-only.md). Bun `1.4.4` SQLite is a local development fixture; deployed auth runs on workerd/nodejs_compat with D1, not Bun or a Node server. Browser/native apps retain the official Better Auth React/Expo clients; the Effect HTTP contract and Orval HTTP SDK own business operations such as `GET /me`. There is no second auth server in TanStack Start and no generated replacement for the Better Auth protocol. These boundaries are requirements, not evidence that migration adoption or deployed auth has been verified.

## Server invariants

- Keep origin/CSRF checks, exact trusted web/mobile origins, database-backed rate limiting and the minimum password length. Deployed Better Auth uses its native Alchemy state-backed random secret; preserve state and resource IDs. Local Bun requires an explicit stable `BETTER_AUTH_SECRET`. Never commit secret values or switch an existing external secret without a reviewed adoption; see [secret ownership](../../infra/README.md#better-auth-secret-ownership).
- Preserve database-backed session checks: cookie session caching is disabled. `/me` checks current validity without renewing cookies because SDK SSR callers cannot deliver the API's cookie changes themselves.
- Return only the profile fields in the public `User` schema. Missing, forged, revoked or expired sessions fail with 401; unavailable storage fails closed rather than becoming an anonymous success.
- Sessions expire after seven days and can renew after one day through the official session client. Each device sign-in creates a separate session; sign-out on one device does not revoke every other device.
- Business SQL and auth use the same environment's database (local SQLite fixture or deployed D1) without sharing ownership of auth tables. Better Auth owns its table migrations. Preserve data, migration histories and the existing secret when changing adapters; do not use a reset as an upgrade. SQLite→D1 is not automatic/transparent: review export/import, isolated validation and cutover. Follow [ADR 0004](../adr/0004-deployment-lifecycle-and-security.md) for migrations, secrets and backups.

## Pre-launch registration policy

Set `project.stages.<stage>.preLaunch: true` in `infra/project.ts` to refuse new
accounts on that stage's API. Local Bun uses `PRE_LAUNCH=true`. Both default to
`false`; returning to `false` restores normal registration, without data cleanup
or a new secret. The dedicated static website route `/pre-launch` is independent
of this server setting and does not change `/` or deployment topology. See the
[page configuration](../../apps/website/pre-launch.md).

Better Auth 1.7.27's native password and emailOTP `disableSignUp` options close
their signup paths. Its `databaseHooks.user.create.before` rejects **every** new
user insertion with `SIGNUP_CLOSED`, including indirect OAuth and SIWE creation,
before links, wallet rows or sessions can be inserted. It does not rely on a
client flag, email lookup, pending OAuth state or a process-global mutable gate.
All instances must receive the new configuration before closure is complete;
an old in-flight Worker is not retroactively reconfigured.

Existing sessions and existing password, OTP, GitHub/X or wallet identities keep
their normal access, as do public capture, account operations and billing. Safe
unverified-account promotion, disabled implicit OAuth linking, origin/CSRF,
verification, rate limits and native session ownership remain unchanged. A
matching provider email is not proof of an existing linked identity. Native OTP
keeps non-enumerating send acknowledgements (no mail for unknown addresses) and
`INVALID_OTP` on first-use proof; password signup uses
`EMAIL_PASSWORD_SIGN_UP_DISABLED`. OAuth/SIWE creation returns the explicit
`SIGNUP_CLOSED` error. No custom auth endpoints or session protocol are added.

## Browser invariants

Cookies remain HttpOnly and Secure under HTTPS. The Start proxy relays the original request's cookies/origin metadata and distinct response Set-Cookie headers, with no-store. Deployed proxy and SSR reads use the API Worker service binding; local development uses HTTP. A binding does not make hostile origins trusted or relax CSRF checks. Keep canonical public auth/trusted origins explicit and separate from internal binding request URLs. The request-scoped session function also sets private/no-store and never shares a user snapshot across SSR requests.

The pathless route guard prevents anonymous page loading, but the API remains the security boundary. `AccountScreen` hides the previous user's profile immediately on an identity mismatch and invalidates router data. Keep periodic 60-second revalidation, focus/connectivity refresh, known-expiry hiding and hidden protected UI on revalidation errors. Session changes are bounded polling/signals, not instantaneous server push.

## Native invariants

Use the official Expo client and SecureStore for cookie persistence; disabled optimistic session caching must not become disabled cookie persistence. Native profile calls use `getCookie()` and explicit SDK options. Hide protected content when validity cannot be established.

The pinned Expo plugin clears its cookie before the sign-out request completes. The screen retains an unconfirmed logout credential only in memory, hides protected UI immediately, and retries revocation with that original credential. It blocks another sign-in until confirmation. Do not simplify a retry to an unauthenticated second `signOut()` call. Closing the app before confirmation loses the in-memory retry credential; the original server session can remain valid until expiry. Do not claim cross-restart revocation or persist that credential in ordinary storage/logs.

## Email-code access

Email/password remains available. Web and Expo also use the official `emailOTPClient()` and the API's native `emailOTP` plugin for passwordless sign-in or signup. Better Auth generates and verifies six-digit codes, hashes them in its verification table (`storeOTP: 'hashed'`), expires them after five minutes, allows three guesses, consumes successful codes and rotates codes on resend. No handwritten OTP or password hashing is used. Sending and verification endpoints have database-backed per-path limits of three requests per minute per client IP; requesting more codes does not bypass those HTTP limits.

The API trusts only Cloudflare's edge-supplied `CF-Connecting-IP`, not arbitrary `X-Forwarded-For`. The web proxy preserves that header through the native binding. Public production traffic must enter through Cloudflare; do not remove visitor IP headers with a Managed Transform. Missing trusted IPs use Better Auth's shared fallback bucket, not unlimited sending. Local HTTP is only a development fixture; forwarded headers are not an authentication boundary there. Validate real edge→binding client-IP behavior before public release.

Code sign-in proves email ownership and sets `emailVerified`. For an existing **already verified** account, the password and other sessions remain. For an existing **unverified** account, the pinned Better Auth plugin first deletes unproven account links (including its password) and revokes prior sessions before issuing the mailbox owner's session. This prevents account pre-hijacking; do not disable it or promise existing unverified passwords survive. Password registration alone does not prove email ownership. MFA, roles, tenancy and private MCP authentication remain outside this scope.

### Password verification and recovery

Password signup/sign-in requires verified email (`requireEmailVerification`). The emailOTP plugin overrides default verification mail with a code; password signup sends it using Better Auth's native fallback, and rejected unverified sign-in sends a replacement. The UI uses `emailOtp.verifyEmail({email,otp})`, then asks for password sign-in. This intentionally does **not** use passwordless `signIn.emailOtp` for signup verification: that is the separate first-proof promotion policy above and removes an unverified password. There is no password confirmation field or inactive remember-me control; password visibility can be toggled.

Forgot password uses `emailOtp.requestPasswordReset({email})`, then `emailOtp.resetPassword({email,otp,password})`. Codes share the native six-digit, five-minute, three-attempt, hashed/rotating policy and endpoint throttles. Reset enforces the same minimum 12-character password, consumes the code, revokes existing sessions via `revokeSessionsOnPasswordReset`, verifies an unverified email natively and returns to sign-in without minting a new session. Unknown-address requests receive the native generic acknowledgement. All verification/recovery mail uses the existing private local capture or Cloudflare transport, never a second mail provider.

`/me` rejects legacy unverified password sessions as 401, not 503. Verified users retain normal access. For an unverified email, it reads native account links after validating the session: only SIWE/GitHub/Twitter proof **without** a credential account is exempt from the email guard. Storage errors still fail with 503. This read does not renew cookies. The public `email` string is empty until the email is verified, so internal provider placeholders are never displayed as contact addresses. This policy does not infer identity or authorization from an email suffix.

### Optional social sign-in

Set **both** `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` or `TWITTER_CLIENT_ID`/`TWITTER_CLIENT_SECRET` in the API environment. Incomplete pairs stay disabled. Alchemy resolves the same optional configuration as API Worker secret bindings; configure these in the approved deployment environment, not `infra/project.ts` or browser bundles. CI deployment environments must supply configured pairs as well. Client visibility is explicit: set `VITE_AUTH_GITHUB`/`VITE_AUTH_TWITTER` and `EXPO_PUBLIC_AUTH_GITHUB`/`EXPO_PUBLIC_AUTH_TWITTER` to `true` only for enabled providers, then rebuild. A public UI flag is not backend authorization and cannot enable a provider without its secret.

Register exact OAuth 2 callback URLs `<BETTER_AUTH_URL>/api/auth/callback/github` and `/twitter` at the providers. Web passes absolute current-origin `/account` and `/login` callbacks; Expo uses its official `expoClient` system-browser flow and the trusted `tstack://` scheme. Better Auth owns OAuth state, PKCE where used, callback validation, cookie exchange and origin/CSRF enforcement. Do not parse deep-link tokens yourself or add wildcard trusted origins. Enable provider email scopes/permissions in its console; X may return no verified email, in which case its native placeholder remains internal.

Implicit email-based OAuth account linking is disabled. An existing email under a different provider is an explicit linking error, not a silently merged identity or new duplicate account. The account-management linking flow is not implemented in this lot. Returning users use their existing method; a wallet connection does not claim an unrelated email account.

### Ethereum wallet adaptation

Better Auth 1.7.27's native SIWE plugin/client owns nonce storage, single-use consumption, wallet account/session creation and cross-chain identity reuse. Unlike V1, `siwe.nonce({})` takes no wallet or chain, and `siwe.verify({message,signature})` takes those values from the signed message. Do not restore the old request shape. Anonymous wallet accounts use the plugin's non-routable placeholder email internally; no real email is required.

The verifier preserves V1's `siwe` parsing and `viem` signature validation with server-owned canonical **web** host/origin, nonce, address, chain, issued-at/not-before and mandatory expiration checks. Only Ethereum, Polygon, Optimism, Arbitrum and Base are allowed; messages last at most ten minutes, under the native fifteen-minute nonce TTL. Failed verification consumes a nonce too; retry requests a new one. SIWE endpoints have database-backed three-per-minute IP limits. These are EOA signatures, not a claim of smart-contract-wallet/ERC-1271 support.

Web uses V1's RainbowKit, Wagmi 2, viem and siwe. Set `VITE_WALLETCONNECT_PROJECT_ID` to a public Reown project ID and allowlist actual web origins in Reown. The UI connects a wallet, offers a supported network, requests a nonce, signs, verifies, then loads the protected account. RainbowKit is a DOM UI, **not React Native compatible**. Expo instead uses `@reown/appkit-react-native` with its Wagmi adapter and the same viem/siwe proof. Set `EXPO_PUBLIC_WALLETCONNECT_PROJECT_ID` and `EXPO_PUBLIC_WEB_URL` (exact API `WEB_ORIGIN`, not the API origin). AppKit's connection/preferences storage is separate from Better Auth's SecureStore credentials. The native compatibility module, random-values, NetInfo and application modules require an appropriate development/native build; Expo Go support is not promised. Babel enables the documented import-meta transform. Native wallet redirects use `tstack://`.

Tests and JavaScript exports do not establish external OAuth callbacks, WalletConnect relay/project access, wallet app switching, SecureStore persistence on device or store acceptance. Validate iOS and Android development builds with real configured providers and a wallet separately. App Store guideline 4.8 can require an equivalent privacy-preserving sign-in option when social login is primary unless an exception applies; Google Play and Apple crypto/wallet policies also need review for the actual product and region. No Apple/Google sign-in, store submission or distribution approval is implemented or implied here.

### Local capture versus real delivery

Ordinary `pnpm dev` writes JSON email messages to `apps/api/.local/emails`, or `AUTH_EMAIL_DIRECTORY` relative to the API working directory. Messages contain `to`, `subject`, `text` and `html`; both bodies carry the same native OTP and lifecycle purpose. Open the newest relevant file privately and enter its code. Files are created exclusively with mode 0600 in a mode-0700 directory and are Git-ignored. They contain usable credentials: never serve them, commit them, put them in screenshots/logs, or reuse the capture transport in production. Delete local messages when finished; no automatic mailbox retention policy is configured. The [transactional email guide](transactional-email.md) describes the shared branded template, safe customization and offline verification.

Deployed delivery uses Cloudflare **Email Sending**, not IMAP or inbound forwarding, through Alchemy's native `SendEmail`/`Send` binding restricted to `project.emailFrom` in `infra/project.ts`. The sender must be an address on the configured Cloudflare zone/subdomain with Email Service domain onboarding/authentication completed. Infrastructure validation checks syntax/zone membership, not deliverability. The small `await-email-delivery` context plugin replaces the pinned integration's error-swallowing background behavior: delivery failure becomes a generic no-store 503, not a success acknowledgement. It does not implement OTP cryptography, storage or sessions. Success means provider acceptance, not guaranteed inbox arrival.

Cloudflare currently permits free sending to verified destination addresses; arbitrary recipients require Workers Paid and its sending allowance/overage. See [Email Sending pricing](https://developers.cloudflare.com/email-service/platform/pricing/) and [setup](https://developers.cloudflare.com/email-service/get-started/). This is distinct from recipient inbox access: there is no IMAP integration here. Offline capture is the default because it needs no credentials, sends no real emails, does not consume quotas and works without a network. Real Cloudflare delivery from a local integration run remains separately authorized operator work; there is no credential-bearing local sending switch or automatic cloud bootstrap in `pnpm dev`.

## Account settings

Web and Expo update the display name using the official Better Auth client.
They inspect native account links before offering an existing-password change:
credential accounts supply the current password and set `revokeOtherSessions`;
OTP/social/wallet-only accounts have no password form. Adding a first password
is not implemented.

Email changes use the native emailOTP `requestEmailChange` / `changeEmail`
flow. The six-digit, hashed, expiring, single-use code targets the new address
and is scoped to the authenticated user. The old address is unchanged until
verification succeeds. `verifyCurrentEmail: false` intentionally allows a
wallet account without a mailbox to establish a verified address; core
link-based `user.changeEmail` is not separately enabled.

Avatars use the Effect contract/generated SDK, not an auth protocol extension.
`POST /me/avatar` accepts a PNG/JPEG/WebP binary body up to 2 MiB. The API checks
the session and browser Origin before reading a size-limited stream, detects
raster signatures rather than trusting filenames/MIME, and rejects SVG. This
is not a full image decoder/transcoder. Web previews a selected file; native
uses the photo library and Expo's binary File/fetch APIs. The web proxy streams
only this upload without buffering it first or forwarding caller content-length.

R2 has one private, deterministic object per user; no image/base64 is stored
in D1. `/me` includes a nullable versioned private image path, and `GET
/me/avatar` reads only the session owner's object, with no-store and nosniff.
No caller-supplied user ID, object key or public URL grants access. Removal is
idempotent through `POST /me/avatar/remove`. Ordinary Bun development uses
persistent **local** Miniflare R2 under `<DATABASE_PATH>.avatars`, never a
remote bucket. The native image request carries the official Expo cookie.

Deletion uses `deleteUser` with explicit UI confirmation. Credential users
submit their password; passwordless users must sign in again within five
minutes (native Better Auth session freshness), without a mailbox challenge.
The native deletion removes users, account links and sessions; application
hooks remove the avatar before deletion (fail closed on storage failure),
then sweep again to cover concurrent uploads. An upload rechecks its session
after writing and removes its object if deletion won the race. A failure after
identity deletion is reported as not fully confirmed, not as a rolled-back
account. Cross-service deletion is not transactional.

The native `beforeDelete` hook also enforces the [billing deletion policy](../../packages/billing/README.md#runtime-and-lifecycle), before avatar cleanup. Every renewable subscription must already be canceled; fresh paginated Polar reads, not local webhook state or the UI preflight, decide. A confirmed cancellation with remaining access requires a separate explicit acknowledgement of immediate, permanent access loss on web/native, sent through the official client's request headers. Remaining days do not require waiting. Provider uncertainty fails closed. No implicit cancellation/refund is performed; non-cascading commercial references survive identity deletion. Native password/fresh-session checks and final session revocation are unchanged.

## Integration verification

Retain the same server, browser and native invariants when changing the backend integration. Test register/sign-in, `/me`, renewal, expiry/revocation, hostile origins, storage failure, separate device sessions and sign-out. Cover email-code signup, replay, expiry, guesses, resend, throttling, delivery failure and verified/unverified existing-account promotion. Verify restart/redeploy preservation with the same database and secret, SSR request isolation, no-store, distinct Set-Cookie forwarding and missing-binding failure. Native Jest mocks cover UI behavior, not real SecureStore/network behavior; API integration needs real Bun SQLite and local workerd/D1 coverage under Vitest. Local SQLite alone cannot prove D1 execution/limits or deployed auth. Existing-data adoption, live routes/bindings, cookie/origin behavior, Cloudflare Email delivery and isolated D1 recovery remain separately approved deferred checks in the [deployment guide](deployment.md); no cloud operation, even plan/state bootstrap, is authorized here.
