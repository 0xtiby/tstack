import { fireEvent, renderRouter } from "expo-router/testing-library";

beforeEach(() => {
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
