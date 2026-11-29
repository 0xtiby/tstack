import { defaultLocale, messages } from '../i18n/index.js';

// Customize this identity once for both local and deployed auth emails.
export const authEmailBrand = { name: 'Your SaaS' };

// Keep lifecycle copy together for future translation. Better Auth owns the
// code, its purpose and its five-minute lifetime; this module only presents it.
const copy = messages.email.purposes;
const common = messages.email;

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character]!;
  });

/** Complete transport-neutral message. Dynamic values are text, never markup. */
export function authEmail(
  { email, otp, type }: { email: string; otp: string; type: keyof typeof copy },
  brand = authEmailBrand,
) {
  const { subject, instruction } = copy[type];
  const text = [
    brand.name,
    subject,
    instruction,
    common.code(otp),
    common.expiry,
    common.safety,
    `${common.recipient} ${email}`,
  ].join('\n\n');
  const html = `<!doctype html>
<html lang="${defaultLocale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#f3f5f9;color:#172033;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f5f9;">
    <tr><td align="center" style="padding:40px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
        <tr><td style="padding:0 8px 24px;font-size:22px;font-weight:700;overflow-wrap:anywhere;">${escapeHtml(brand.name)}</td></tr>
        <tr><td style="padding:32px 24px;background-color:#ffffff;border:1px solid #dce2ec;border-top:4px solid #2563eb;border-radius:8px;">
          <p style="margin:0 0 16px;color:#475569;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;">${escapeHtml(common.security)}</p>
          <h1 style="margin:0 0 16px;font-size:26px;line-height:1.25;">${escapeHtml(subject)}</h1>
          <p style="margin:0 0 24px;font-size:16px;line-height:1.6;">${escapeHtml(instruction)}</p>
          <p style="margin:0 0 24px;padding:20px 8px;background-color:#eff4ff;border:1px solid #dbe6fe;border-radius:6px;text-align:center;font-family:'Courier New',monospace;font-size:32px;font-weight:700;letter-spacing:4px;overflow-wrap:anywhere;">${escapeHtml(otp)}</p>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;">${escapeHtml(common.expiry)}</p>
          <p style="margin:0;padding-top:24px;border-top:1px solid #dce2ec;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(common.safety)}</p>
        </td></tr>
        <tr><td style="padding:24px 8px;color:#475569;font-size:12px;line-height:1.6;overflow-wrap:anywhere;">${escapeHtml(common.recipient)} ${escapeHtml(email)}<br>${escapeHtml(brand.name)} &middot; ${escapeHtml(common.security)}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { to: email, subject, text, html };
}
