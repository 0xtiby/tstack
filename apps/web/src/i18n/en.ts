export const en = {
  locale: "en",
  appName: "TStack",
  pageTitle: "TStack | Web",
  auth: {
    account: "Account",
    accountHeading: "Your account",
    accountDescription:
      "Your identity is managed by the API. Your session stays signed in across reloads.",
    signIn: "Sign in",
    signUp: "Create account",
    signOut: "Sign out",
    signInDescription:
      "Welcome back. Sign in with your verified email address.",
    signUpDescription:
      "Create your account, then verify your email to get started.",
    email: "Email",
    name: "Name",
    password: "Password",
    working: "Please wait…",
    unavailable: "Authentication is unavailable. Please try again.",
    invalidCredentials: "Email or password is incorrect.",
    unverified: "Verify your email address before signing in.",
    invalidRegistration:
      "We could not create your account. Check your details or try signing in.",
    throttled: "Too many attempts. Please wait before trying again.",
    verifyHeading: "Check your email",
    verifyDescription:
      "Open the verification link in your inbox, then sign in. Links expire after 24 hours.",
    resend: "Send verification email",
    sent: "If your address needs verification, a link is on its way. Wait at least one minute before requesting another.",
    verified: "Email verified. You can now sign in.",
    emailStatus: "Verified email",
  },
  navigation: {
    main: "Main navigation",
    home: "Home",
    health: "API health",
  },
  home: {
    heading: "Web application",
    description: "A starting point for your application.",
  },
  health: {
    title: "API health | TStack",
    heading: "API health",
    description: "Live status from the API, loaded through the generated SDK.",
    status: "Status",
    pending: "Checking API health…",
  },
  pending: "Loading…",
  error: {
    heading: "Something went wrong",
    description: "Please try again.",
    retry: "Try again",
  },
  notFound: {
    heading: "Page not found",
    description: "This page does not exist.",
    back: "Back to home",
  },
} as const;
