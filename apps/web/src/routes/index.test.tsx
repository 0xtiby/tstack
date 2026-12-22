import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { Route } from "./index";

afterEach(cleanup);

test("the home page identifies the application without business features", () => {
  const Home = Route.options.component!;
  render(<Home />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Web application" }),
  ).toBeDefined();
  expect(
    screen.getByText("A starting point for your application."),
  ).toBeDefined();
});
