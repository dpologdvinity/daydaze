// Test helper: gives jsdom's `<canvas>` elements a fake 2D context, since jsdom
// has none. Every drawing method is a no-op unless the test supplies one, so
// code that paints textures runs in Node. Call after `installDom()`.

/** Patches `document.createElement` so canvases answer `getContext` with a
 * fake; `methods` override or add context methods. Returns the undo function. */
export function stubCanvas2d(
  methods: Record<string, unknown> = {},
): () => void {
  const create = document.createElement.bind(document);
  const base: Record<string, unknown> = {
    measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    ...methods,
  };
  const ctx = new Proxy(base, {
    get: (target, prop) =>
      typeof prop === "string" && prop in target ? target[prop] : () => {},
  });
  const patched: typeof document.createElement = (
    tag: string,
    options?: ElementCreationOptions,
  ) => {
    const el = create(tag, options);
    if (tag === "canvas")
      Object.defineProperty(el, "getContext", { value: () => ctx });
    return el;
  };
  document.createElement = patched;
  return () => {
    document.createElement = create;
  };
}
