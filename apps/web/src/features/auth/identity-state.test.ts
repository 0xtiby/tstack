// @vitest-environment node
import { expect, test } from "vitest";
import { createIdentityState } from "./identity-state";
import type { Identity } from "./identity";

const alice: Identity = {
  id: "alice",
  name: "Alice",
  email: "alice@example.com",
  emailVerified: true,
};

test("logout discards in-flight identity responses and clears private state", async () => {
  let finish!: (identity: Identity) => void;
  let privateData = "Alice's records";
  const state = createIdentityState(
    () =>
      new Promise<Identity>((resolve) => {
        finish = resolve;
      }),
    () => {
      privateData = "";
    },
  );
  const pending = state.read();
  state.reset();
  finish(alice);
  expect(await pending).toBeNull();
  expect(privateData).toBe("");
});

test("switching accounts and a 401 clear private state, unchanged identity does not", async () => {
  let next: Identity | null = alice;
  let privateData: string;
  const state = createIdentityState(
    async () => next,
    () => {
      privateData = "";
    },
  );
  state.adopt(alice);
  privateData = "Alice's records";
  await state.read();
  expect(privateData).toBe("Alice's records");
  next = { ...alice, id: "bob", name: "Bob" };
  await state.read();
  expect(privateData).toBe("");
  privateData = "Bob's records";
  next = null;
  await state.read();
  expect(privateData).toBe("");
});
