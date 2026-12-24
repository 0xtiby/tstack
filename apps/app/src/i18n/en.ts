export const en = {
  brand: "TStack",
  auth: {
    loading: "Checking your session…",
    offline: "Can’t reach your account",
    retry: "Try again",
    account: "My account",
    logout: "Sign out",
    logoutError: "Couldn’t sign out. Please try again.",
    signIn: "Sign in",
    register: "Create account",
    newAccount: "Create an account",
    existing: "Already have an account? Sign in",
    email: "Email address",
    invalidEmail: "Enter a valid email address.",
    send: "Continue with email code",
    busy: "Please wait…",
    verify: "Check your email",
    sent: "Enter the six-digit code sent to",
    code: "Six-digit code",
    correct: "Change email",
    resend: "Resend code",
    countdown: (seconds: number) => `Resend in ${seconds}s`,
    invalid: "That code isn’t valid. Try again.",
    expired: "That code expired. Request a new one.",
    locked: "Too many attempts. Request a new code.",
    limited: "Too many requests. Try again later.",
    failed: "Couldn’t connect. Please try again.",
  },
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
