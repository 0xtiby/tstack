import { fireEvent, renderRouter } from "expo-router/testing-library";

const mockUser = { id: "1", email: "reader@example.com", name: "", image: "" };
const mockUpdate = jest.fn(async ({ name }: { name: string }) => {
  mockUser.name = name;
  return { data: { status: true }, error: null };
});

jest.mock("better-auth/client", () => ({
  createAuthClient: () => ({
    getSession: async () => ({
      data: {
        user: { ...mockUser },
        session: { expiresAt: new Date(Date.now() + 60000) },
      },
    }),
    getCookie: async () => "session=fixture",
    updateUser: mockUpdate,
  }),
}));

beforeEach(() => {
  Object.assign(mockUser, {
    id: "1",
    email: "reader@example.com",
    name: "",
    image: "",
  });
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async () =>
      Response.json({ id: mockUser.id, email: mockUser.email }),
    );
});

test("profile initials follow confirmed saves and drafts stay with their owner", async () => {
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  expect(await app.findByText("R")).toBeVisible();
  await fireEvent.press(app.getByText("Profile"));
  const input = () => app.getByLabelText("Name (optional)");
  const save = () => fireEvent.press(app.getByText("Save changes"));
  await fireEvent.changeText(input(), "  Ada   de Lovelace  ");
  mockUpdate.mockRejectedValueOnce(new Error("offline"));
  await save();
  expect(
    await app.findByText("Couldn’t save your name. Try again."),
  ).toBeVisible();
  expect(app.getByText("R")).toBeVisible();
  await save();
  expect(await app.findByText("AL")).toBeVisible();
  expect(app.getByText("Ada   de Lovelace")).toBeVisible();
  await fireEvent.changeText(input(), "  ");
  await save();
  expect(await app.findByText("R")).toBeVisible();
  expect(mockUpdate).toHaveBeenLastCalledWith({ name: "" });
  await fireEvent.changeText(input(), "Private draft");
  Object.assign(mockUser, { id: "2", email: "other@example.com" });
  await save();
  expect(await app.findByText("other@example.com")).toBeVisible();
  expect(mockUser.name).toBe("");
  expect(app.queryByDisplayValue("Private draft")).toBeNull();
  expect(app.queryByText("reader@example.com")).toBeNull();
});

test("the Google photo replaces initials only after loading", async () => {
  const image = "https://lh3.googleusercontent.com/a/profile";
  Object.assign(mockUser, { name: "Ada Lovelace", image });
  const app = await renderRouter("./src/app", { initialUrl: "/account" });
  expect(await app.findByText("AL")).toBeVisible();
  const photo = app.getByLabelText("Google profile photo");
  expect(photo.props.source.uri).toBe(image);
  await fireEvent(photo, "load");
  expect(photo).toBeVisible();
  expect(app.queryByText("AL")).toBeNull();
  expect(app.getByText("Ada Lovelace")).toBeVisible();
  await fireEvent(photo, "error");
  expect(app.getByText("AL")).toBeVisible();
  expect(app.queryByLabelText("Google profile photo")).toBeNull();
});
