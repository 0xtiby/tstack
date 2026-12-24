import { act, fireEvent, renderRouter } from "expo-router/testing-library";

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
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
  await fireEvent.press(await app.findByText("Create an account"));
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
