import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP, type EmailOTPOptions } from "better-auth/plugins/email-otp";

export const authOptions = (
  sendVerificationOTP: EmailOTPOptions["sendVerificationOTP"],
) => ({
  logger: { disabled: true },
  advanced: {
    ipAddress: { ipAddressHeaders: ["cf-connecting-ip"], ipv6Subnet: 128 },
  },
  rateLimit: {
    enabled: true,
    storage: "database" as const,
  },
  // Let Effect sanitize unexpected errors before the HTTP router logs SQL parameters.
  onAPIError: { throw: true },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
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
