import { template as change } from "./generated/change-email.ts";
import { template as reset } from "./generated/reset-password.ts";
import { template as signIn } from "./generated/sign-in.ts";
import { template as verification } from "./generated/verification.ts";

const renderer = (template: typeof signIn) => (otp: string) => ({
  subject: template.subject,
  html: template.html.replace("OTP_CODE", otp),
  text: template.text.replace("OTP_CODE", otp),
});

export const signInEmail = renderer(signIn);
export const verificationEmail = renderer(verification);
export const changeEmail = renderer(change);
export const resetPasswordEmail = renderer(reset);
