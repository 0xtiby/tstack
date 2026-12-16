import { en } from "../../../i18n/en";

const messages: Record<string, string> = {
  SESSION_NOT_FRESH: en.auth.recovery.recentRequired,
  UNAUTHORIZED: en.auth.recovery.recentRequired,
  PASSWORD_ALREADY_SET: en.auth.recovery.passwordExists,
  INVALID_PASSWORD: en.auth.recovery.invalidPassword,
  PASSWORD_TOO_SHORT: en.auth.recovery.invalidPassword,
  PASSWORD_TOO_LONG: en.auth.recovery.invalidPassword,
  INVALID_TOKEN: en.auth.recovery.invalidLink,
  TOKEN_EXPIRED: en.auth.recovery.invalidLink,
  CREDENTIAL_ACCOUNT_NOT_FOUND: en.auth.recovery.passwordless,
  EMAIL_NOT_VERIFIED: en.auth.unverified,
};

export function recoveryMessage(error: { status: number; code?: string }) {
  if (error.status === 429) return en.auth.throttled;
  if (error.status >= 500) return en.auth.unavailable;
  return messages[error.code ?? ""] ?? en.auth.recovery.invalidEmail;
}
