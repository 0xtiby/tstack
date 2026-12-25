import { fireEvent, renderRouter } from "expo-router/testing-library";

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
});

test("recovery waits for a confirmed password and a complete reset code", async () => {
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({}, { status: 401 }));
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  await fireEvent.press(await app.findByText("Use a password"));
  const email = "me@example.com";
  await fireEvent.changeText(app.getByLabelText("Email address"), email);
  await fireEvent.press(app.getByText("Forgot password?"));
  await fireEvent.press(app.getByText("Send reset code"));
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  expect(auth!.emailOtp.requestPasswordReset).toHaveBeenCalledWith({ email });
  expect(app.getByRole("button", { name: "Resend in 30s" })).toBeDisabled();
  await fireEvent.changeText(app.getByLabelText("Six-digit code"), "012345");
  const password = "NEWPASS1!";
  await fireEvent.changeText(app.getByLabelText("New password"), password);
  await fireEvent.press(app.getByText("Save password"));
  expect(app.getByText("Passwords don’t match.")).toBeVisible();
  expect(auth!.emailOtp.resetPassword).not.toHaveBeenCalled();
  await fireEvent.changeText(app.getByLabelText("Confirm password"), password);
  await fireEvent.press(app.getByText("Save password"));
  expect(auth!.emailOtp.resetPassword).toHaveBeenCalledWith({
    email,
    otp: "012345",
    password,
  });
  expect(await app.findByText("Sign in with password")).toBeVisible();
});

test("a change refreshes the account, then a first-password reset closes it", async () => {
  const email = "reader@example.com";
  const account = { id: "1", email };
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json(account))
    .mockResolvedValueOnce(Response.json(account));
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  const save = async () => {
    await fireEvent.changeText(app.getByLabelText("New password"), "NEWPASS1!");
    await fireEvent.changeText(
      app.getByLabelText("Confirm password"),
      "NEWPASS1!",
    );
    await fireEvent.press(app.getByText("Save password"));
  };
  await fireEvent.press(await app.findByText("Change password"));
  await fireEvent.changeText(
    app.getByLabelText("Current password"),
    "ORIGINAL1!",
  );
  await save();
  await fireEvent.press(await app.findByText("Back to my account"));
  expect(fetch).toHaveBeenCalledTimes(2);
  await fireEvent.press(app.getByText("Set or reset password"));
  await fireEvent.press(app.getByText("Send reset code"));
  await fireEvent.changeText(app.getByLabelText("Six-digit code"), "012345");
  await save();
  expect(await app.findByText("Sign in")).toBeVisible();
  expect(app.queryByText(email)).toBeNull();
});
