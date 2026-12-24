import { fireEvent, renderRouter, waitFor } from "expo-router/testing-library";

test("security identifies this device, signs out one device and then all others", async () => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ id: "1", email: "me@example.com" }),
    );
  const device = (id: string, userAgent: string, ipAddress: string) => ({
    id,
    token: `fixture-${id}`,
    userId: "1",
    userAgent,
    ipAddress,
    createdAt: new Date("2026-03-05T12:00:00Z"),
  });
  const here = device("here", "Chrome/130.0", "192.0.2.1");
  const tablet = device("tablet", "Safari/605.1", "192.0.2.2");
  const phone = device("phone", "Firefox/130.0", "192.0.2.3");
  jest
    .mocked(auth!.listSessions)
    .mockResolvedValueOnce({ data: [tablet, here, phone], error: null })
    .mockResolvedValueOnce({ data: [here, phone], error: null })
    .mockResolvedValueOnce({ data: [here], error: null });
  jest
    .mocked(auth!.revokeSession)
    .mockResolvedValue({ data: { status: true }, error: null });
  jest
    .mocked(auth!.revokeOtherSessions)
    .mockResolvedValue({ data: { status: true }, error: null });
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  await fireEvent.press(await app.findByText("Active sessions"));
  expect(await app.findByText("This device")).toBeVisible();
  expect(app.getByText("192.0.2.1")).toBeVisible();
  expect(app.getAllByText(/2026/)).toHaveLength(3);
  expect(app.getAllByText("Sign out device")).toHaveLength(2);
  await fireEvent.press(app.getByLabelText(/Sign out Safari.*192.0.2.2/));
  expect(auth!.revokeSession).toHaveBeenCalledWith({ token: "fixture-tablet" });
  await waitFor(() => expect(app.queryByText("192.0.2.2")).toBeNull());
  await fireEvent.press(await app.findByText("Sign out all other devices"));
  expect(auth!.revokeOtherSessions).toHaveBeenCalled();
  expect(await app.findByText("No other devices are signed in.")).toBeVisible();
  expect(app.queryByText("192.0.2.3")).toBeNull();
});
