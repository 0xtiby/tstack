import { template as change } from "./generated/change-email.ts";
import { template as deletion } from "./generated/delete-account.ts";
import { template as reset } from "./generated/reset-password.ts";
import { template as signIn } from "./generated/sign-in.ts";
import { template as verification } from "./generated/verification.ts";

const renderer =
  (template: typeof signIn, placeholder = "OTP_CODE") =>
  (value: string) => ({
    subject: template.subject,
    html: template.html.replace(placeholder, value),
    text: template.text.replace(placeholder, value),
  });

export const signInEmail = renderer(signIn);
export const verificationEmail = renderer(verification);
export const changeEmail = renderer(change);
export const resetPasswordEmail = renderer(reset);
export const deleteAccountEmail = renderer(deletion, "DELETE_URL");
