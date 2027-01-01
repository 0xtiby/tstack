import { fireEvent, renderRouter } from "expo-router/testing-library";

test("same-day Apple links have distinct visible and accessible unlink targets", async () => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  const { auth } =
    jest.requireActual<typeof import("@/lib/auth")>("@/lib/auth");
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ id: "1", email: "reader@example.com" }),
    );
  const createdAt = new Date(2026, 2, 5);
  const apple = {
    providerId: "apple",
    id: "local-a1234",
    accountId: "private-subject",
    createdAt,
  };
  const second = { ...apple, id: "local-b1234", accountId: "other-subject" };
  const google = { providerId: "google", id: "local-google", createdAt };
  (auth!.listAccounts as jest.Mock)
    .mockResolvedValueOnce({ data: [apple, second, google] })
    .mockResolvedValue({ data: [apple, google] });
  jest.mocked(auth!.unlinkAccount).mockResolvedValue({
    data: { status: true },
    error: null,
  });
  const app = await renderRouter("./src/app", {
    initialUrl: "/sign-in-methods",
  });
  const date = createdAt.toLocaleDateString();
  expect(await app.findByText(`${date} · a1234`)).toBeVisible();
  expect(app.getByText(`${date} · b1234`)).toBeVisible();
  expect(app.getByLabelText(`Unlink Apple ${date} · a1234`)).toBeEnabled();
  expect(app.getByLabelText("Unlink Google")).toBeEnabled();
  await fireEvent.press(app.getByLabelText(`Unlink Apple ${date} · b1234`));
  expect(auth!.unlinkAccount).toHaveBeenCalledWith({ accountId: second.id });
  expect(await app.findByLabelText("Unlink Apple")).toBeEnabled();
});
