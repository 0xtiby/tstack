export const en = {
  brand: "TStack",
  home: {
    title: "Universal starter",
    description:
      "One app for iOS, Android and the web. Check the API connection to make sure your setup is ready.",
    check: "Check API health",
  },
  backHome: "Back to Home",
  notFound: {
    title: "Not Found",
    description:
      "This page doesn’t exist. Check the address or return to the home screen.",
  },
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
