import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP, type EmailOTPOptions } from "better-auth/plugins/email-otp";

export function requirePasswordComplexity(password: string) {
  if (
    !/\p{Lu}/u.test(password) ||
    !/\d/.test(password) ||
    !/[\p{P}\p{S}]/u.test(password)
  ) {
    throw new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD" });
  }
}

export const authOptions = (
  sendVerificationOTP: EmailOTPOptions["sendVerificationOTP"],
) => ({
  logger: { disabled: true },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  emailVerification: { sendOnSignIn: true, autoSignInAfterVerification: true },
  advanced: {
    ipAddress: { ipAddressHeaders: ["cf-connecting-ip"], ipv6Subnet: 128 },
  },
  rateLimit: {
    enabled: true,
    storage: "database" as const,
    customRules: {
      "/sign-up/email": { max: 3, window: 60 },
      "/sign-in/email": { max: 3, window: 60 },
    },
  },
  // Let Effect sanitize unexpected errors before the HTTP router logs SQL parameters.
  onAPIError: { throw: true },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email")
        requirePasswordComplexity(ctx.body.password);
      if (
        ctx.path === "/update-user" &&
        (typeof ctx.body?.name !== "string" ||
          Object.keys(ctx.body).length !== 1)
      ) {
        throw new APIError("BAD_REQUEST");
      }
      if (
        ctx.path === "/email-otp/send-verification-otp" &&
        ctx.body?.type !== "sign-in"
      ) {
        throw new APIError("BAD_REQUEST");
      }
    }),
  },
  plugins: [
    emailOTP({
      overrideDefaultEmailVerification: true,
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 3,
      rateLimit: { max: 3, window: 60 },
      resendStrategy: "rotate",
      storeOTP: "hashed",
      sendVerificationOTP,
    }),
  ],
});
