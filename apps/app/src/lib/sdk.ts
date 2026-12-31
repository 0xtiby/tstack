import { configureSdk } from "@tstack/sdk";
import { t } from "@/i18n/en";

export const configurationError = (() => {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!apiUrl?.trim()) return t.health.missingApiUrl;

  try {
    configureSdk(apiUrl);
    return undefined;
  } catch {
    return t.health.invalidApiUrl;
  }
})();
