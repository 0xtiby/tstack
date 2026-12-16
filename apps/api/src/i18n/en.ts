export const en = {
  organizations: {
    configuration:
      "Read the API-owned organization mode for the authenticated user",
    configurationSuccess: "Organization configuration",
  },
  auth: {
    otp: {
      subject: "Your sign-in code",
      throttled: "Wait one minute before requesting another code",
      invalidType: "Only sign-in codes are supported",
    },
    verifyEmailSubject: "Verify your email address",
    resetPasswordSubject: "Reset your password",
    emailUnavailable: "Email delivery unavailable",
    invalidVerification: "Invalid verification link",
    signInRequired: "Sign in to continue.",
    verificationRequired: "Verify your email address to continue.",
    reauthenticationRequired:
      "Sign in again before changing security settings.",
  },
} as const;
