// Test helper: a stand-in for `document.createElement("canvas")` whose 2D
// context records every call, so painted-texture code (signs, atlases, spine
// strips) runs in Node and tests can assert on what was drawn.

/** One recorded context call: the method and its arguments. */
export type Call = readonly [string, ...unknown[]];

export type FakeCanvas = {
  width: number;
  height: number;
  /** Every context method called, in order. */
  calls: Call[];
  /** The last value each context property was set to (fillStyle, font, ...). */
  props: Map<string, unknown>;
};

/**
 * Installs the fake for the rest of the test (removed in `t.after`) and
 * returns the canvases created so far. `measureText` is 6 px per character.
 */
export function installFakeCanvas(t: { after: (fn: () => void) => void }) {
  const canvases: FakeCanvas[] = [];
  const make = (): FakeCanvas & { getContext: () => object } => {
    const calls: Call[] = [];
    const props = new Map<string, unknown>();
    const ctx = new Proxy(
      {},
      {
        get(_target, name) {
          if (typeof name !== "string") return undefined;
          if (name === "measureText")
            return (text: string) => ({ width: text.length * 6 });
          if (name.startsWith("create"))
            return (...args: unknown[]) => {
              calls.push([name, ...args]);
              return {
                addColorStop: (...a: unknown[]) =>
                  calls.push(["addColorStop", ...a]),
              };
            };
          if (name === "getImageData")
            return (_x: number, _y: number, w: number, h: number) => ({
              data: new Uint8ClampedArray(w * h * 4),
            });
          if (props.has(name)) return props.get(name);
          return (...args: unknown[]) => {
            calls.push([name, ...args]);
          };
        },
        set(_target, name, value) {
          if (typeof name === "string") props.set(name, value);
          return true;
        },
      },
    );
    return { width: 0, height: 0, calls, props, getContext: () => ctx };
  };
  const had = Reflect.has(globalThis, "document");
  const before = Reflect.get(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    value: {
      createElement: () => {
        const c = make();
        canvases.push(c);
        return c;
      },
    },
    configurable: true,
    writable: true,
  });
  t.after(() => {
    if (had)
      Object.defineProperty(globalThis, "document", {
        value: before,
        configurable: true,
        writable: true,
      });
    else Reflect.deleteProperty(globalThis, "document");
  });
  return canvases;
}
