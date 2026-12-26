// jsdom setup for React component tests. `npm test` runs every file in one
// process (test isolation off), so the DOM globals must not outlive the file
// that needs them: call `installDom()` in `before`, load React and Testing
// Library with dynamic `import()` inside it (they bind to the globals), and
// call the returned function in `after`, both inside a `describe` (root hooks
// would wrap every file in the run).
import { JSDOM } from "jsdom";

const GLOBALS = [
  "window",
  "document",
  "navigator",
  "IS_REACT_ACT_ENVIRONMENT",
] as const;

/** Install jsdom globals; returns a function that restores the previous ones. */
export function installDom(): () => void {
  const dom = new JSDOM("<!doctype html><body></body>", {
    url: "http://localhost/",
  });
  const previous = GLOBALS.map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  );
  const next = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  // defineProperty, not assignment: Node's `navigator` is a getter-only global.
  for (const key of GLOBALS) {
    Object.defineProperty(globalThis, key, {
      value: next[key],
      configurable: true,
      writable: true,
    });
  }
  return () => {
    dom.window.close();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  };
}
