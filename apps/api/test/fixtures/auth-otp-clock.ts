// Imported only by the isolated test Worker, never by the production entrypoint.
export function installTestClock() {
  let now = Date.now();
  const SystemDate = Date;
  globalThis.Date = new Proxy(SystemDate, {
    construct(target, args) {
      return Reflect.construct(target, args.length ? args : [now]);
    },
    get(target, key) {
      return key === "now" ? () => now : Reflect.get(target, key);
    },
  });
  return (value: string | undefined) => {
    if (value !== undefined && Number.isFinite(Number(value)))
      now = Number(value);
  };
}
