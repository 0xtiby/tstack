import { act, fireEvent, renderRouter } from "expo-router/testing-library";
import product from "../../../package.json";

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test/v1";
});

test("Home opens Health and checks the configured API", async () => {
  const response = Promise.withResolvers<Response>();
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ id: "1", email: "me@example.com" }))
    .mockReturnValue(response.promise);
  const app = await renderRouter("./src/app");
  expect(await app.findByText(product.displayName)).toBeVisible();
  await fireEvent.press(
    await app.findByRole("button", { name: "Check API health" }),
  );
  expect(app.getPathname()).toBe("/health");
  expect(
    app.getByRole("progressbar", { name: "Checking API health…", busy: true }),
  ).toBeVisible();
  await act(() => response.resolve(Response.json({ status: "ok" })));
  expect(await app.findByText("API status: ok")).toBeVisible();
  expect(fetch).toHaveBeenCalledWith(
    "https://api.example.test/v1/health",
    expect.anything(),
  );
  await fireEvent.press(app.getByRole("button", { name: "Back to Home" }));
  expect(app.getPathname()).toBe("/");
});

test("Health hides upstream errors", async () => {
  jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      Response.json({ message: "private details" }, { status: 503 }),
    );
  const app = await renderRouter("./src/app", { initialUrl: "/health" });
  expect(await app.findByRole("alert")).toHaveTextContent(
    /Unable to check API health/,
  );
  expect(app.queryByText(/private details/)).toBeNull();
});

test("unknown routes offer a way home", async () => {
  const app = await renderRouter("./src/app", { initialUrl: "/unknown/path" });
  expect(app.getByRole("header", { name: "Not Found" })).toBeVisible();
  await fireEvent.press(app.getByRole("button", { name: "Back to Home" }));
  expect(app.getPathname()).toBe("/");
});
