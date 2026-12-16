import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { afterEach, expect, test, vi } from "vitest";
import { getRouter } from "../../router";

// Vitest does not run Start's client/server compiler; select the browser side.
vi.mock("@tanstack/react-start", async (original) => ({
  ...(await original<object>()),
  createIsomorphicFn: () => ({
    server: () => ({ client: (fn: unknown) => fn }),
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("two tabs keep explicit organization contexts and a denied rename keeps its data", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com/api");
  const organizations = [
    { id: "alpha", name: "Alpha" },
    { id: "beta", name: "Beta" },
  ];
  const reads: string[] = [];
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/configuration"))
      return Response.json({ collaborationEnabled: true });
    if (url.pathname.endsWith("/list")) return Response.json(organizations);
    if (url.pathname.endsWith("/update")) {
      expect(JSON.parse(String(init?.body)).organizationId).toBe("alpha");
      return Response.json({ message: "private SQL" }, { status: 403 });
    }
    const id = url.searchParams.get("organizationId")!;
    reads.push(id);
    return Response.json({
      ...organizations.find((org) => org.id === id),
      members: [{ userId: "alice", role: "owner" }],
      invitations: [],
    });
  });
  const tabs = ["alpha", "beta"].map((id) => {
    const router = getRouter({
      readIdentity: async () => ({
        id: "alice",
        name: "Alice",
        email: "a@example.com",
        emailVerified: true,
      }),
    });
    router.update({
      ...router.options,
      history: createMemoryHistory({
        initialEntries: [`/organizations/${id}`],
      }),
    });
    return router;
  });
  try {
    await Promise.all(tabs.map((tab) => tab.load()));
    expect(tabs.map((tab) => tab.state.matches.at(-1)?.status)).toEqual([
      "success",
      "success",
    ]);
    render(<RouterProvider router={tabs[0]!} />);
    await screen.findByRole("heading", { name: "Alpha" });
    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "Denied" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("heading", { name: "Alpha" })).toBeTruthy();
    expect(screen.queryByText("private SQL")).toBeNull();
    await tabs[1]!.invalidate();
    expect(tabs[1]!.state.location.pathname).toBe("/organizations/beta");
    expect(reads).toEqual(expect.arrayContaining(["alpha", "beta"]));
    await waitFor(() =>
      expect(
        screen
          .getByRole("button", { name: "Save name" })
          .hasAttribute("disabled"),
      ).toBe(false),
    );
  } finally {
    tabs.forEach((tab) => tab.options.context.queryClient.clear());
  }
});

test("individual mode automatically opens the personal organization without collaboration controls", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com/api");
  vi.stubGlobal("fetch", async (input: string) => {
    const path = new URL(String(input)).pathname;
    if (path.endsWith("/configuration"))
      return Response.json({ collaborationEnabled: false });
    if (path.endsWith("/list"))
      return Response.json([{ id: "personal:alice", name: "Alice" }]);
    return Response.json({
      id: "personal:alice",
      name: "Alice",
      members: [{ userId: "alice", role: "owner" }],
      invitations: [],
    });
  });
  const router = getRouter({
    readIdentity: async () => ({
      id: "alice",
      name: "Alice",
      email: "a@example.com",
      emailVerified: true,
    }),
  });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/organizations"] }),
  });
  try {
    await router.load();
    render(<RouterProvider router={router} />);
    await screen.findByRole("heading", { name: "Alice" });
    expect(decodeURIComponent(router.state.location.pathname)).toBe(
      "/organizations/personal:alice",
    );
    expect(
      screen.queryByRole("navigation", { name: "Switch organization" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Create organization" }),
    ).toBeNull();
  } finally {
    router.options.context.queryClient.clear();
  }
});

test("creating an organization opens its explicit URL using the native operation", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com/api");
  let created = false;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    if (path.endsWith("/configuration"))
      return Response.json({ collaborationEnabled: true });
    if (path.endsWith("/list"))
      return Response.json(
        created ? [{ id: "new-org", name: "Research" }] : [],
      );
    if (path.endsWith("/create")) {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        name: "Research",
        keepCurrentActiveOrganization: true,
      });
      created = true;
    }
    return Response.json({
      id: "new-org",
      name: "Research",
      members: [{ userId: "alice", role: "owner" }],
      invitations: [],
    });
  });
  const router = getRouter({
    readIdentity: async () => ({
      id: "alice",
      name: "Alice",
      email: "a@example.com",
      emailVerified: true,
    }),
  });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/organizations"] }),
  });
  try {
    await router.load();
    render(<RouterProvider router={router} />);
    await screen.findByRole("heading", { name: "Organizations" });
    fireEvent.change(screen.getByLabelText("Organization name"), {
      target: { value: "Research" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Create organization" }),
    );
    await screen.findByRole("heading", { name: "Research" });
    expect(router.state.location.pathname).toBe("/organizations/new-org");
  } finally {
    router.options.context.queryClient.clear();
  }
});

test("losing membership hides the organization on focus without changing another tab's URL", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com/api");
  let allowed = true;
  let reads = 0;
  vi.stubGlobal("fetch", async (input: string) => {
    const path = new URL(String(input)).pathname;
    if (path.endsWith("/configuration"))
      return Response.json({ collaborationEnabled: true });
    if (path.endsWith("/list"))
      return Response.json(
        allowed ? [{ id: "alpha", name: "Secret Alpha" }] : [],
      );
    reads++;
    return Response.json(
      allowed
        ? {
            id: "alpha",
            name: "Secret Alpha",
            members: [{ userId: "alice", role: "member" }],
            invitations: [],
          }
        : { code: "FORBIDDEN" },
      { status: allowed ? 200 : 403 },
    );
  });
  const router = getRouter({
    readIdentity: async () => ({
      id: "alice",
      name: "Alice",
      email: "a@example.com",
      emailVerified: true,
    }),
  });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/organizations/alpha"] }),
  });
  try {
    await router.load();
    render(<RouterProvider router={router} />);
    await screen.findByRole("heading", { name: "Secret Alpha" });
    expect(screen.queryByRole("button", { name: "Save name" })).toBeNull();
    expect(reads).toBe(1);
    allowed = false;
    window.dispatchEvent(new Event("focus"));
    await screen.findByRole("heading", { name: "Organization unavailable" });
    expect(screen.queryByText("Secret Alpha")).toBeNull();
    expect(router.state.location.pathname).toBe("/organizations/alpha");
    expect(
      router.options.context.queryClient.getQueryData([
        "organizations",
        "alice",
        "alpha",
      ]),
    ).toBeUndefined();
  } finally {
    router.options.context.queryClient.clear();
  }
});

test("a revoked API session clears private queries and redirects to sign in", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.example.com/api");
  vi.stubGlobal("fetch", async () =>
    Response.json({ code: "UNAUTHORIZED" }, { status: 401 }),
  );
  const router = getRouter({
    readIdentity: async () => ({
      id: "alice",
      name: "Alice",
      email: "a@example.com",
      emailVerified: true,
    }),
  });
  router.update({
    ...router.options,
    history: createMemoryHistory({ initialEntries: ["/organizations/alpha"] }),
  });
  router.options.context.queryClient.setQueryData(
    ["private", "alice"],
    "Old private data",
  );
  try {
    await router.load();
    render(<RouterProvider router={router} />);
    await screen.findByRole("heading", { name: "Sign in" });
    expect(router.state.location.pathname).toBe("/sign-in");
    expect(
      router.options.context.queryClient.getQueryData(["private", "alice"]),
    ).toBeUndefined();
  } finally {
    router.options.context.queryClient.clear();
  }
});
