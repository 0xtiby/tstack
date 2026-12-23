import { renderRouter } from "expo-router/testing-library";

test("an invalid API URL gives safe guidance without fetching", async () => {
  process.env.EXPO_PUBLIC_API_URL = "https://example.test/?token=private";
  const fetch = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error());
  const app = await renderRouter("./src/app", { initialUrl: "/health" });
  expect(app.getByRole("alert")).toHaveTextContent(
    /EXPO_PUBLIC_API_URL must be an HTTP\(S\) URL/,
  );
  expect(app.queryByText(/private/)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
