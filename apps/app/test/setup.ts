// Initialize the router's native fetch polyfill before tests spy on fetch.
import "expo-router";

jest.mock("expo-web-browser", () => ({
  openAuthSessionAsync: jest.fn(async (_url, callback) => ({
    type: "success",
    url: callback.includes("/sign-in-methods?")
      ? callback
      : `${callback}&code=074a9a19-54b9-463b-94b3-ff414d8e4726`,
  })),
}));

jest.mock("expo-apple-authentication", () => ({
  AppleAuthenticationButton: jest.requireActual("react-native").Pressable,
  AppleAuthenticationButtonStyle: { BLACK: 0 },
  AppleAuthenticationButtonType: { CONTINUE: 1 },
  AppleAuthenticationScope: { EMAIL: 0, FULL_NAME: 1 },
  isAvailableAsync: jest.fn(async () => true),
  signInAsync: jest.fn(),
}));

// Reanimated 4.7 loads native CSS event handlers even from its Jest mock.
jest.mock("react-native-reanimated/src/initializers.native", () => ({
  initializeReanimatedModule: jest.fn(),
}));

// Jest's native runtime cannot load Better Auth's ESM client or the Keychain.
jest.mock("@better-auth/expo/client", () => ({ expoClient: () => ({}) }));
jest.mock("better-auth/client/plugins", () => ({ emailOTPClient: () => ({}) }));
jest.mock("better-auth/client", () => ({
  createAuthClient: () => ({
    $fetch: jest.fn(async () => ({ data: { success: true } })),
    getSession: jest.fn(async () => ({
      data: {
        user: { id: "1", name: "" },
        session: { id: "here", expiresAt: new Date(Date.now() + 60000) },
      },
      error: null,
    })),
    getCookie: async () => "session=fixture",
    listAccounts: jest.fn(),
    linkSocial: jest.fn(),
    unlinkAccount: jest.fn(),
    listSessions: jest.fn(),
    revokeSession: jest.fn(),
    revokeOtherSessions: jest.fn(),
    deleteUser: jest.fn(async ({ token }) => ({
      data: {
        success: true,
        message: token ? "User deleted" : "Verification email sent",
      },
      error: null,
    })),
    changePassword: jest.fn(async () => ({ error: null })),
    emailOtp: {
      requestPasswordReset: jest.fn(async () => ({ error: null })),
      resetPassword: jest.fn(async () => ({ error: null })),
      sendVerificationOtp: jest.fn(async () => ({ error: null })),
      verifyEmail: jest.fn(async () => ({ error: null })),
      requestEmailChange: jest.fn(async () => ({ error: null })),
      changeEmail: jest.fn(async () => ({ error: null })),
    },
    signUp: { email: jest.fn(async () => ({ error: null })) },
    signIn: {
      social: jest.fn(async () => ({ data: { redirect: false }, error: null })),
      emailOtp: jest.fn(async () => ({ error: null })),
      email: jest.fn(async () => ({ error: null })),
    },
    signOut: jest.fn(async () => ({ error: null })),
  }),
}));
