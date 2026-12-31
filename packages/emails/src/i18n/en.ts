import product from "../../../../package.json" with { type: "json" };

export const signIn = {
  subject: `Your ${product.displayName} sign-in code`,
  instruction: `Enter this code to sign in to ${product.displayName}:`,
  expiry: "This code expires in 5 minutes. Never share it with anyone.",
  footer: "If you didn’t request this code, you can ignore this email.",
};

export const verification = {
  ...signIn,
  subject: `Verify your ${product.displayName} email address`,
  instruction: `Enter this code to verify your email address for ${product.displayName}:`,
};

export const changeEmail = {
  ...signIn,
  subject: `Confirm your new ${product.displayName} email address`,
  instruction: `Enter this code to confirm your new email address in ${product.displayName}:`,
};

export const resetPassword = {
  ...signIn,
  subject: `Your ${product.displayName} password reset code`,
  instruction: `Enter this code to reset your ${product.displayName} password:`,
};

export const deleteAccount = {
  subject: `Confirm deletion of your ${product.displayName} account`,
  instruction:
    "Sign in to the same account to confirm permanent deletion. You can’t undo this action.",
  action: "Review account deletion",
  expiry:
    "This single-use link expires in 24 hours. Never share it with anyone.",
  footer:
    "If you didn’t request deletion, ignore this email. Your account will stay active.",
};
