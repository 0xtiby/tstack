import { t } from "@/i18n/en";

export function otpFeedback(
  { code, status }: { code?: string; status: number },
  verifying: boolean,
) {
  if (status === 429) return t.auth.limited;
  if (code === "OTP_EXPIRED") return t.auth.expired;
  if (code === "TOO_MANY_ATTEMPTS") return t.auth.locked;
  if (status === 400 && verifying) return t.auth.invalid;
  return t.auth.failed;
}
