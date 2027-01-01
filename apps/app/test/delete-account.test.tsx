import { fireEvent, renderRouter } from "expo-router/testing-library";
import { Platform } from "react-native";

beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ id: "1", email: "remove@example.com" }),
    );
});

test("settings warn before sending a deletion link", async () => {
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  await fireEvent.press(await app.findByText("Delete account"));
  expect(await app.findByText(/can’t undo/)).toBeVisible();
  expect(auth!.deleteUser).not.toHaveBeenCalled();
  await fireEvent.press(app.getByText("Send deletion link"));
  expect(auth!.deleteUser).toHaveBeenCalledWith({});
  expect(await app.findByText(/24 hours/)).toBeVisible();
});

test("opening a link requires confirmation and removes private content on success", async () => {
  const token = "a".repeat(32);
  const app = await renderRouter("./src/app", {
    initialUrl: `/delete-account#${token}`,
  });
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  const confirm = await app.findByText("Permanently delete account");
  expect(auth!.deleteUser).not.toHaveBeenCalledWith({ token });
  await fireEvent.press(confirm);
  expect(auth!.deleteUser).toHaveBeenCalledWith({ token });
  expect(await app.findByText("Sign in")).toBeVisible();
  expect(app.queryByText(/remove@example.com/)).toBeNull();
});

test.each([
  ["Google", "matching"],
  ["Apple", "matching"],
  ["Google", "unrelated"],
  ["Google", "mismatched"],
  ["Google", "expired"],
])("Web %s deletion link: %s return", async (provider, scenario) => {
  const url =
    provider === "Google"
      ? "https://accounts.google.com/authorize"
      : "https://appleid.apple.com/auth/authorize";
  jest.replaceProperty(Platform, "OS", "web");
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID =
    "web.apps.googleusercontent.com";
  process.env.EXPO_PUBLIC_APPLE_BROWSER_ENABLED = "true";
  const token = "b".repeat(32);
  const initialUrl = `/delete-account#${token}`;
  const location = {
    href: `https://app.example.test${initialUrl}`,
    search: "",
    replace: jest.fn(),
  };
  const store = new Map<string, string>();
  Object.assign(globalThis, {
    location,
    sessionStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    },
  });
  try {
    const { auth } =
      jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
    jest
      .mocked(auth!.getSession)
      .mockResolvedValueOnce({ data: null, error: null });
    const social = auth!.signIn.social as jest.Mock;
    social.mockResolvedValueOnce({ data: { redirect: true, url } });
    const login = await renderRouter("./src/app", { initialUrl });
    await fireEvent.press(await login.findByText(`Continue with ${provider}`));
    expect(location.replace).toHaveBeenCalledWith(url);
    const { callbackURL } = social.mock.calls.at(-1)![0];
    expect(callbackURL).not.toContain(token);
    expect(social).toHaveBeenLastCalledWith({
      provider: provider.toLowerCase(),
      callbackURL,
      errorCallbackURL: callbackURL,
    });
    await login.unmount();
    const callback = new URL(callbackURL);
    if (scenario === "unrelated") callback.search = "";
    if (scenario === "mismatched") callback.search = "?resumeDeletion=other";
    if (scenario === "expired")
      jest.spyOn(Date, "now").mockReturnValue(Date.now() + 11 * 60_000);
    location.href = callback.href;
    location.search = callback.search;
    const returned = await renderRouter("./src/app", {
      initialUrl: callback.pathname + callback.search,
    });
    if (scenario !== "matching") {
      expect(await returned.findByText("Send deletion link")).toBeVisible();
      expect(store.size).toBe(0);
      return;
    }
    const confirm = await returned.findByText("Permanently delete account");
    expect(store.size).toBe(0);
    expect(auth!.deleteUser).not.toHaveBeenCalled();
    await fireEvent.press(confirm);
    expect(auth!.deleteUser).toHaveBeenCalledWith({ token });
  } finally {
    Reflect.deleteProperty(globalThis, "location");
    Reflect.deleteProperty(globalThis, "sessionStorage");
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    delete process.env.EXPO_PUBLIC_APPLE_BROWSER_ENABLED;
  }
});
