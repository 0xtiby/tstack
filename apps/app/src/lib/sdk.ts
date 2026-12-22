import { configureSdk } from "@tstack/sdk";
import { en } from "@/i18n/en";

export const configurationError = (() => {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!apiUrl?.trim()) return en.health.missingApiUrl;

  try {
    configureSdk(apiUrl);
    return undefined;
  } catch {
    return en.health.invalidApiUrl;
  }
})();
