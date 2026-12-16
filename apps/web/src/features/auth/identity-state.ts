import type { Identity } from "./identity";

// Only the last user ID and generation live here, never a session cache.
// The generation fences asynchronous work across logout even without cancellation.
export function createIdentityState(
  load: () => Promise<Identity | null>,
  clearPrivateState: () => void,
) {
  let identity: string | null | undefined;
  let generation = 0;
  function reset() {
    generation++;
    identity = null;
    clearPrivateState();
  }
  function adopt(user: Identity | null) {
    const next = user?.id ?? null;
    if (identity !== next) generation++;
    if (identity !== undefined && identity !== next) clearPrivateState();
    identity = next;
  }
  return {
    reset,
    adopt,
    async read() {
      const started = generation;
      const user = await load();
      if (started !== generation) return null;
      adopt(user);
      return user;
    },
  };
}
