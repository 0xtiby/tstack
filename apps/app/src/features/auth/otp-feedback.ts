import { en } from "@/i18n/en";

export function otpFeedback(
  { code, status }: { code?: string; status: number },
  verifying: boolean,
) {
  if (status === 429) return en.auth.limited;
  if (code === "OTP_EXPIRED") return en.auth.expired;
  if (code === "TOO_MANY_ATTEMPTS") return en.auth.locked;
  if (status === 400 && verifying) return en.auth.invalid;
  return en.auth.failed;
}
