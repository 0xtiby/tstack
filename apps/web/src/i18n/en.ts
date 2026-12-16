export const en = {
  locale: "en",
  appName: "TStack",
  pageTitle: "TStack | Web",
  organizations: {
    heading: "Organizations",
    create: "Create organization",
    manage: "Manage organizations",
    createDenied: "The organization could not be created. Please try again.",
    name: "Organization name",
    save: "Save name",
    saved: "Organization name saved.",
    switch: "Switch organization",
    context:
      "This tab stays in this organization, independently of your other tabs.",
    readOnly: "Only the Owner and Admins can change organization settings.",
    renameDenied:
      "The name could not be saved. Your access may have changed. Refresh and try again.",
    unavailableHeading: "Organization unavailable",
    unavailable:
      "We could not load this organization. You may no longer have access.",
  },
  auth: {
    recovery: {
      forgot: "Forgot password?",
      forgotHeading: "Recover your account",
      forgotDescription:
        "Request a single-use password reset link. It expires after one hour.",
      sendLink: "Send reset link",
      sent: "If an account exists for this address, a reset link is on its way. Wait at least one minute before requesting another.",
      reset: "Reset password",
      resetDescription:
        "Choose a new password. This signs out every existing device.",
      resetDone:
        "Password reset. All previous sessions have ended. Sign in with your new password.",
      invalidLink:
        "This reset link is missing, expired or already used. Request a new one.",
      security: "Account security",
      securityDescription:
        "Password and email changes require a sign-in within the last 15 minutes.",
      currentPassword: "Current password",
      newPassword: "New password",
      passwordAction: "Password action",
      changePassword: "Change password",
      addPassword: "Add password",
      passwordless: "Use Add password if you sign in without a password.",
      passwordSaved: "Password saved.",
      passwordExists:
        "This account already has a password. Choose Change password instead.",
      invalidPassword:
        "Check your current password and use 8 to 128 characters for the new password.",
      newEmail: "New email",
      changeEmail: "Change email",
      emailSent:
        "If the address is available, a verification link is on its way. Your current email stays active until you verify the new address.",
      invalidEmail:
        "We could not change your email. Check the address or request another link.",
      recentRequired: "Sign in again before changing your credentials.",
      back: "Back to account",
    },
    otp: {
      title: "Sign in with an email code",
      description: "Sign in or create an account without a password.",
      send: "Send sign-in code",
      sent: "Check your inbox for a six-digit code. It expires in five minutes.",
      code: "Sign-in code",
      verify: "Verify and sign in",
      resend: "Send another code",
      changeEmail: "Use another email",
      password: "Sign in with a password",
      invalid:
        "The code is invalid or expired. Try again or request another code.",
      throttled:
        "Please wait at least one minute before requesting another code, or try again later.",
    },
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
  sessions: {
    heading: "Sessions and devices",
    description: "Review your active devices and revoke access immediately.",
    current: "This device",
    unknownDevice: "Unknown device",
    lastActive: "Last active",
    revoke: "Revoke",
    revokeOthers: "Revoke all other sessions",
    reauthenticate:
      "Sign in again to review your devices. Renewing a session does not confirm recent authentication.",
    signInAgain: "Sign in again",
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
