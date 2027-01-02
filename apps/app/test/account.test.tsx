import { act, fireEvent, renderRouter } from "expo-router/testing-library";
import { openAuthSessionAsync } from "expo-web-browser";
import { Platform } from "react-native";

const redirect = {
  data: { redirect: false, url: "https://accounts.google.com/authorize" },
  error: null,
};

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
});

afterEach(() => {
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  delete process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED;
});

test.each(["android", "ios"] as const)(
  "%s resumes Google browser sign-in only after a session exists",
  async (os) => {
    jest.replaceProperty(Platform, "OS", os);
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID =
      "web.apps.googleusercontent.com";
    if (os === "ios") {
      process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED = "true";
    }
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({}, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json({ id: "1", email: "reader@example.com" }),
      );
    const app = await renderRouter("./src/app", { initialUrl: "/account" });
    await app.findByText("Sign in");
    const { auth } =
      jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
    const social = (auth!.signIn.social as jest.Mock)
      .mockReset()
      .mockResolvedValueOnce(redirect)
      .mockResolvedValueOnce(redirect);
    jest.mocked(auth!.$fetch).mockClear();
    jest.mocked(openAuthSessionAsync).mockResolvedValueOnce({
      type: "success",
      url: "tstack-mobile:///account?attempt=stale&cookie=unexpected",
    });
    await fireEvent.press(app.getByText("Continue with Google"));
    expect(auth!.$fetch).not.toHaveBeenCalled();
    expect(app.getByLabelText("Email address")).toBeEnabled();
    expect(await app.findByText(/Google sign-in didn’t finish/)).toBeVisible();
    await fireEvent.press(app.getByText("Continue with Google"));
    const [first, retry] = social.mock.calls.map(([request]) => request);
    for (const request of [first, retry]) {
      expect(request.provider).toBe("google");
      expect(request.callbackURL).toMatch(/^\/account\?attempt=[a-f0-9-]{36}$/);
      expect(request.errorCallbackURL).toBe(request.callbackURL);
    }
    expect(retry.callbackURL).not.toBe(first.callbackURL);
    const verifier = retry.fetchOptions.headers["x-mobile-verifier"];
    expect(retry.disableRedirect).toBe(true);
    expect(verifier).not.toBe(first.fetchOptions.headers["x-mobile-verifier"]);
    expect(
      JSON.stringify(jest.mocked(openAuthSessionAsync).mock.calls),
    ).not.toContain(verifier);
    expect(auth!.$fetch).toHaveBeenCalledWith("/mobile/exchange", {
      method: "POST",
      body: { code: "074a9a19-54b9-463b-94b3-ff414d8e4726", verifier },
    });
    expect(await app.findByText("reader@example.com")).toBeVisible();
  },
);

test("Security lists linked methods and protects the last one even with email codes", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID =
    "web.apps.googleusercontent.com";
  const profile = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ id: "1", email: "reader@example.com" }),
    );
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  const apple = { id: "a", providerId: "apple" };
  const google = { id: "g", providerId: "google" };
  (auth!.listAccounts as jest.Mock)
    .mockResolvedValueOnce({ data: [apple] })
    .mockResolvedValueOnce({ data: [apple] })
    .mockResolvedValueOnce({ data: [apple, google] })
    .mockResolvedValue({ data: [apple] });
  (auth!.linkSocial as jest.Mock).mockResolvedValue(redirect);
  (auth!.unlinkAccount as jest.Mock).mockResolvedValue({
    data: { status: true },
  });
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  await fireEvent.press(await app.findByText("Sign-in methods"));
  expect(await app.findByText("Apple")).toBeVisible();
  expect(app.queryByLabelText("Unlink Apple")).toBeNull();
  await fireEvent.press(app.getByLabelText("Link Google"));
  expect(auth!.linkSocial).toHaveBeenCalledWith({
    provider: "google",
    disableRedirect: true,
    fetchOptions: expect.any(Object),
    callbackURL: expect.stringMatching(
      /^\/sign-in-methods\?attempt=[a-f0-9-]{36}$/,
    ),
    errorCallbackURL: expect.stringMatching(
      /^\/sign-in-methods\?attempt=[a-f0-9-]{36}$/,
    ),
  });
  expect(await app.findByText(/Couldn’t link this account/)).toBeVisible();
  await fireEvent.press(app.getByLabelText("Link Google"));
  await fireEvent.press(await app.findByLabelText("Unlink Google"));
  expect(auth!.unlinkAccount).toHaveBeenCalledWith({ accountId: "g" });
  await app.findByLabelText("Link Google");
  expect(profile).toHaveBeenCalledTimes(4);
  await fireEvent.press(app.getByText("Set or reset password"));
  expect(await app.findByText("Send reset code")).toBeVisible();
});

test("iOS keeps Google hidden without Apple", async () => {
  jest.replaceProperty(Platform, "OS", "ios");
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID =
    "web.apps.googleusercontent.com";
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({}, { status: 401 }));
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  await app.findByText("Sign in");
  expect(app.queryByText("Continue with Google")).toBeNull();
  expect(app.getByText("Use a password")).toBeVisible();
});

test("Web Google sign-in preserves the signed consent query and leaves email available on failure", async () => {
  jest.replaceProperty(Platform, "OS", "web");
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID =
    "web.apps.googleusercontent.com";
  const href =
    "https://app.example.test/consent?scope=read&scope=write&value=a%20b";
  const replace = jest.fn();
  Object.assign(globalThis, {
    location: {
      href: `${href}#private`,
      replace,
      search: new URL(href).search,
    },
  });
  try {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({}, { status: 401 }));
    const app = await renderRouter("./src/app", { initialUrl: "/consent" });
    await app.findByText("Sign in");
    const { auth } =
      jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
    const social = auth!.signIn.social as jest.Mock;
    social
      .mockRejectedValueOnce(new Error("private details"))
      .mockResolvedValueOnce({
        data: { redirect: true, url: "https://accounts.google.com/authorize" },
      });
    await fireEvent.press(app.getByText("Continue with Google"));
    expect(app.getByRole("alert")).toBeVisible();
    expect(app.getByText("Continue with email code")).toBeVisible();
    expect(app.getByText("Use a password")).toBeVisible();
    await fireEvent.press(app.getByText("Continue with Google"));
    expect(social).toHaveBeenCalledWith({
      provider: "google",
      callbackURL: href,
      errorCallbackURL: href,
    });
    expect(replace).toHaveBeenCalledWith(
      "https://accounts.google.com/authorize",
    );
  } finally {
    Reflect.deleteProperty(globalThis, "location");
  }
});

test("a private link waits for the session and retries an outage in place", async () => {
  const response = Promise.withResolvers<Response>();
  jest
    .spyOn(globalThis, "fetch")
    .mockReturnValueOnce(response.promise)
    .mockResolvedValueOnce(Response.json({ id: "1", email: "me@example.com" }));
  const app = await renderRouter("./src/app", {
    initialUrl: "/account?returnTo=https://untrusted.test",
  });
  expect(app.queryByText("Sign in")).toBeNull();
  await act(() => response.reject(new TypeError("offline")));
  await fireEvent.press(await app.findByText("Try again"));
  expect(await app.findByText("me@example.com")).toBeVisible();
  expect(app.getPathname()).toBe("/account");
});

test("an expired account resumes after a pasted code and logout removes private content", async () => {
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({}, { status: 401 }))
    .mockResolvedValueOnce(
      Response.json({ id: "1", email: "reader@example.com" }),
    );
  const app = await renderRouter("./src/app", {
    initialUrl: "/account?returnTo=https://untrusted.test",
  });
  await app.findByText("Sign in");
  expect(app.queryByText("Continue with Google")).toBeNull();
  await fireEvent.press(app.getByText("Create an account"));
  await fireEvent.changeText(
    app.getByLabelText("Email address"),
    "wrong@example.com",
  );
  await fireEvent.press(app.getByText("Continue with email code"));
  expect(app.getByText("Resend in 30s")).toBeVisible();
  await fireEvent.press(app.getByText("Change email"));
  await fireEvent.changeText(
    app.getByLabelText("Email address"),
    "reader@example.com",
  );
  await fireEvent.press(app.getByText("Continue with email code"));
  const input = app.getByLabelText("Six-digit code");
  await fireEvent.changeText(input, "01234");
  expect(fetch).toHaveBeenCalledTimes(1);
  await fireEvent.changeText(input, "012 345");
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  expect(auth!.signIn.emailOtp).toHaveBeenCalledWith({
    email: "reader@example.com",
    otp: "012345",
  });
  expect(await app.findByText("My account")).toBeVisible();
  expect(app.getByText("reader@example.com")).toBeVisible();
  expect(app.getPathname()).toBe("/account");
  await fireEvent.press(app.getByText("Sign out"));
  expect(await app.findByText("Sign in")).toBeVisible();
  expect(app.queryByText("reader@example.com")).toBeNull();
});

test("password registration checks each rule live and confirms before verification", async () => {
  const email = "new@example.com";
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({}, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ id: "1", email }));
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  await fireEvent.press(await app.findByText("Create an account"));
  await fireEvent.press(app.getByText("Use a password"));
  await fireEvent.changeText(app.getByLabelText("Email address"), email);
  const input = app.getByLabelText("Password");
  for (const [value, hint] of [
    ["ABCDE1!", "8–128 characters"],
    ["A1!".padEnd(129, "X"), "8–128 characters"],
    ["abcdef1!", "One uppercase letter"],
    ["ABCDEFG!", "One digit"],
    ["ABCDEFG1", "One special character"],
    ["ABCDEF1 ", "One special character"],
  ] as const) {
    await fireEvent.changeText(input, value);
    expect(app.getByText(`○ ${hint}`)).toBeVisible();
  }
  await fireEvent.changeText(input, "A1!".padEnd(128, "X"));
  expect(app.queryByText(/^○ /)).toBeNull();
  const password = "ABCDEF1!";
  await fireEvent.changeText(input, password);
  await fireEvent.press(app.getByText("Send verification code"));
  expect(app.getByText("Passwords don’t match.")).toBeVisible();
  await fireEvent.changeText(app.getByLabelText("Confirm password"), password);
  await fireEvent.press(app.getByText("Send verification code"));
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  expect(auth!.signUp.email).toHaveBeenCalledWith({
    name: "",
    email,
    password,
  });
  await fireEvent.changeText(app.getByLabelText("Six-digit code"), "012345");
  expect(auth!.emailOtp.verifyEmail).toHaveBeenCalledWith({
    email,
    otp: "012345",
  });
  expect(await app.findByText("My account")).toBeVisible();
});
