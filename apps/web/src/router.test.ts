// @vitest-environment node
import { expect, test } from "vitest";
import { getRouter } from "./router";

test("SSR requests cannot read or overwrite each other's query data", () => {
  const first = getRouter().options.context.queryClient;
  const second = getRouter().options.context.queryClient;

  first.setQueryData(["request"], { value: "first request" });
  expect(second.getQueryData(["request"])).toBeUndefined();
  second.setQueryData(["request"], { value: "second request" });
  expect(first.getQueryData(["request"])).toEqual({ value: "first request" });
  expect(second.getQueryData(["request"])).toEqual({ value: "second request" });

  first.clear();
  second.clear();
});
