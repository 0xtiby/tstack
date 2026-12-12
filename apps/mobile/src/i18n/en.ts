export const en = {
  health: {
    title: "API health",
    missingApiUrl:
      "Set EXPO_PUBLIC_API_URL to your API base URL, then restart the app bundle.",
    invalidApiUrl:
      "EXPO_PUBLIC_API_URL must be an HTTP(S) URL without a query or fragment. Update it and restart the app bundle.",
    pending: "Checking API health…",
    statusLabel: "API status:",
    failure: "Unable to check API health. Please try again later.",
  },
} as const;
