import { template } from "./generated/sign-in.ts";

export const signInEmail = (otp: string) => ({
  subject: template.subject,
  html: template.html.replace("OTP_CODE", otp),
  text: template.text.replace("OTP_CODE", otp),
});
