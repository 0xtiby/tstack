export const signIn = {
  subject: "Your TStack sign-in code",
  instruction: "Enter this code to sign in to TStack:",
  expiry: "This code expires in 5 minutes. Never share it with anyone.",
  footer: "If you didn’t request this code, you can ignore this email.",
};

export const verification = {
  ...signIn,
  subject: "Verify your TStack email address",
  instruction: "Enter this code to verify your email address for TStack:",
};

export const changeEmail = {
  ...signIn,
  subject: "Confirm your new TStack email address",
  instruction: "Enter this code to confirm your new email address in TStack:",
};

export const resetPassword = {
  ...signIn,
  subject: "Your TStack password reset code",
  instruction: "Enter this code to reset your TStack password:",
};

export const deleteAccount = {
  subject: "Confirm deletion of your TStack account",
  instruction:
    "Sign in to the same account to confirm permanent deletion. You can’t undo this action.",
  action: "Review account deletion",
  expiry:
    "This single-use link expires in 24 hours. Never share it with anyone.",
  footer:
    "If you didn’t request deletion, ignore this email. Your account will stay active.",
};
