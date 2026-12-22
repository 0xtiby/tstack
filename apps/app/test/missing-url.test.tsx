import { renderRouter } from "expo-router/testing-library";

test("a missing API URL gives setup instructions without fetching", async () => {
  delete process.env.EXPO_PUBLIC_API_URL;
  const fetch = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error());
  const app = await renderRouter("./src/app", { initialUrl: "/health" });
  expect(app.getByRole("alert")).toHaveTextContent(/Set EXPO_PUBLIC_API_URL/);
  expect(fetch).not.toHaveBeenCalled();
});
