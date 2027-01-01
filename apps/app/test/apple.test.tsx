import { fireEvent, renderRouter } from "expo-router/testing-library";
import * as Apple from "expo-apple-authentication";

beforeEach(() => {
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
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID =
      "ios.apps.googleusercontent.com";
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
