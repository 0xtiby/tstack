import { template as signIn } from "./generated/sign-in.ts";
import { template as verification } from "./generated/verification.ts";

const renderCode = (template: typeof signIn, otp: string) => ({
  subject: template.subject,
  html: template.html.replace("OTP_CODE", otp),
  text: template.text.replace("OTP_CODE", otp),
});

export const signInEmail = (otp: string) => renderCode(signIn, otp);
export const verificationEmail = (otp: string) => renderCode(verification, otp);
