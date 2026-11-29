const en = {
  email: {
    purposes: {
      'sign-in': {
        subject: 'Your sign-in code',
        instruction: 'Use this code to sign in to your account.',
      },
      'email-verification': {
        subject: 'Verify your email address',
        instruction: 'Use this code to verify your email address.',
      },
      'forget-password': {
        subject: 'Reset your password',
        instruction: 'Use this code to reset your password.',
      },
      'change-email': {
        subject: 'Confirm your email change',
        instruction:
          'Use this code to confirm your new email address. Your current address stays unchanged until you confirm.',
      },
    },
    security: 'Account security',
    expiry: 'This code expires in 5 minutes and can only be used once.',
    safety:
      'If you did not request this code, ignore this email. Never share your code with anyone.',
    recipient: 'Sent to',
    code: (otp: string) => `Your code is ${otp}.`,
  },
};

export type Dictionary = typeof en;
export const dictionaries = { en } satisfies Record<string, Dictionary>;
export type Locale = keyof typeof dictionaries;
export const defaultLocale: Locale = 'en';
export const messages = dictionaries[defaultLocale];
