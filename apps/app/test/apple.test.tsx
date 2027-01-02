import { fireEvent, renderRouter } from "expo-router/testing-library";
import * as Apple from "expo-apple-authentication";
import { Platform } from "react-native";

beforeEach(() => {
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED = "true";
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({}, { status: 401 }))
    .mockResolvedValueOnce(
      Response.json({ id: "1", email: "alias@privaterelay.appleid.com" }),
    );
});

test.each(["disabled", "unavailable"])(
  "Apple stays hidden when %s",
  async (reason) => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID =
      "web.apps.googleusercontent.com";
    if (reason === "disabled")
      process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED = "false";
    else jest.mocked(Apple.isAvailableAsync).mockResolvedValueOnce(false);
    const app = await renderRouter("./src/app", { initialUrl: "/account" });
    expect(await app.findByLabelText("Email address")).toBeEnabled();
    expect(app.queryByTestId("apple-sign-in")).toBeNull();
    expect(app.queryByText("Continue with Google")).toBeNull();
  },
);

test("Apple cancellation and missing proof leave email available; retry resumes the requested account", async () => {
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  const button = await app.findByTestId("apple-sign-in");
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  const signIn = jest.mocked(Apple.signInAsync);
  signIn.mockRejectedValueOnce({ code: "ERR_REQUEST_CANCELED" });
  await fireEvent.press(button);
  expect(app.queryByRole("alert")).toBeNull();
  signIn.mockResolvedValueOnce({
    identityToken: null,
  } as Apple.AppleAuthenticationCredential);
  await fireEvent.press(button);
  expect(app.getByRole("alert")).toBeVisible();
  expect(app.getByLabelText("Email address")).toBeEnabled();
  expect(auth!.signIn.social).not.toHaveBeenCalled();
  signIn.mockResolvedValueOnce({
    identityToken: "fixture",
    fullName: null,
  } as Apple.AppleAuthenticationCredential);
  await fireEvent.press(button);
  expect(await app.findByText("alias@privaterelay.appleid.com")).toBeVisible();
  expect(app.getPathname()).toBe("/account");
  const nonce = signIn.mock.calls.at(-1)?.[0]?.nonce;
  expect(nonce).toBeTruthy();
  expect(auth!.signIn.social).toHaveBeenCalledWith({
    provider: "apple",
    idToken: { token: "fixture", nonce },
  });
});

test("Android offers Apple after email and resumes the private screen only with a session", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  process.env.EXPO_PUBLIC_APPLE_BROWSER_ENABLED = "true";
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  const button = await app.findByText("Continue with Apple");
  expect(app.getAllByText(/^Continue with/)).toEqual([
    app.getByText("Continue with email code"),
    button,
  ]);
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  const social = jest.mocked(auth!.signIn.social);
  const redirect = {
    data: { redirect: false, url: "https://appleid.apple.com/auth/authorize" },
    error: null,
  };
  social.mockResolvedValueOnce(redirect).mockResolvedValueOnce(redirect);
  jest
    .mocked(auth!.getSession)
    .mockResolvedValueOnce({ data: null, error: null });
  await fireEvent.press(button);
  expect(app.getByLabelText("Email address")).toBeEnabled();
  expect(await app.findByText(/Couldn’t sign in with Apple/)).toBeVisible();
  expect(social).toHaveBeenCalledWith({
    provider: "apple",
    disableRedirect: true,
    fetchOptions: expect.any(Object),
    callbackURL: expect.stringMatching(/^\/account\?attempt=[a-f0-9-]{36}$/),
    errorCallbackURL: expect.stringMatching(
      /^\/account\?attempt=[a-f0-9-]{36}$/,
    ),
  });
  await fireEvent.press(button);
  expect(await app.findByText("alias@privaterelay.appleid.com")).toBeVisible();
  expect(app.getPathname()).toBe("/account");
});
