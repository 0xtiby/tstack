// Keep these versioned words aligned with EMAIL_CAPTURE_SOURCES in the API.
// This is simple capture, not verified newsletter enrollment or an account.
const apiUrl = (import.meta.env.PUBLIC_API_URL ?? '').replace(/\/$/, '');
const protection = import.meta.env.PUBLIC_EMAIL_CAPTURE_PROTECTION ?? 'managed';
if (!['managed', 'test', 'disabled'].includes(protection))
  throw new Error('Invalid email capture protection mode');
const siteKey = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY ?? '';
if (
  import.meta.env.DEPLOY_STAGE &&
  (protection === 'test' || /^[123]x0+[A-Z]+$/.test(siteKey))
)
  throw new Error('Turnstile test keys are local only');
if (apiUrl) {
  const url = new URL(apiUrl);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== apiUrl)
    throw new Error('PUBLIC_API_URL must be an API origin');
}
export const emailCapture = {
  enabled: !!apiUrl,
  apiUrl,
  consentVersion: 'updates-v1',
  purpose: 'Product updates',
  consentLabel: 'I agree to receive product updates by email.',
  turnstile:
    protection === 'disabled'
      ? undefined
      : {
          siteKey,
          action:
            protection === 'test'
              ? undefined
              : (import.meta.env.PUBLIC_TURNSTILE_ACTION ?? 'email_capture'),
        },
};
