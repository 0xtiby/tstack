import { fireEvent, renderRouter } from "expo-router/testing-library";

test("change email starts over on resend and refreshes the account only after both proofs", async () => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  const email = "current@example.com";
  const newEmail = "next@example.com";
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ id: "1", email }))
    .mockResolvedValue(Response.json({ id: "1", email: newEmail }));
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  await fireEvent.press(await app.findByText("Change email"));
  await fireEvent.changeText(
    await app.findByLabelText("New email address"),
    newEmail,
  );
  await fireEvent.press(app.getByText("Send code to current address"));
  expect(auth!.emailOtp.sendVerificationOtp).toHaveBeenCalledWith({
    email,
    type: "email-verification",
  });
  const enter = async (code: string) =>
    fireEvent.changeText(await app.findByLabelText("Six-digit code"), code);
  await enter("012 345");
  expect(auth!.emailOtp.requestEmailChange).toHaveBeenCalledWith({
    newEmail,
    otp: "012345",
  });
  expect(auth!.emailOtp.changeEmail).not.toHaveBeenCalled();
  await fireEvent.press(await app.findByText("Restart with a new code"));
  expect(auth!.emailOtp.sendVerificationOtp).toHaveBeenCalledTimes(2);
  await enter("567890");
  await enter("234567");
  expect(auth!.emailOtp.changeEmail).toHaveBeenCalledWith({
    newEmail,
    otp: "234567",
  });
  expect(await app.findByText(newEmail)).toBeVisible();
  expect(app.getPathname()).toBe("/account");
});
