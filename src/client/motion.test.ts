// Tests for the reduced-motion hook and context: tracks matchMedia updates,
// unsubscribes on unmount, and reads the context default or provided value.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "./test-dom.ts";
import {
  ReducedMotionContext,
  usePrefersReducedMotion,
  useReducedMotion,
} from "./motion.ts";

type Rtl = typeof import("@testing-library/react");

describe("reduced motion helpers", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let h: typeof import("react").createElement;
  let originalMatchMedia: PropertyDescriptor | undefined;

  before(async () => {
    restoreDom = installDom();
    originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
  });
  after(() => {
    if (originalMatchMedia) {
      Object.defineProperty(window, "matchMedia", originalMatchMedia);
    }
    restoreDom();
  });
  afterEach(() => rtl.cleanup());

  test("usePrefersReducedMotion reflects matchMedia and reacts to changes", () => {
    let matches = false;
    const listeners = new Set<() => void>();
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: () => ({
        get matches() {
          return matches;
        },
        addEventListener(_event: string, fn: () => void) {
          listeners.add(fn);
        },
        removeEventListener(_event: string, fn: () => void) {
          listeners.delete(fn);
        },
      }),
    });

    function Probe() {
      return h("span", null, usePrefersReducedMotion() ? "yes" : "no");
    }

    const view = rtl.render(h(Probe));
    assert.equal(view.container.textContent, "no");
    assert.equal(listeners.size, 1);

    rtl.act(() => {
      matches = true;
      for (const fn of listeners) fn();
    });
    assert.equal(view.container.textContent, "yes");

    view.unmount();
    assert.equal(listeners.size, 0);
  });

  test("useReducedMotion defaults to false and reads ReducedMotionContext", () => {
    function Probe() {
      return h("span", null, useReducedMotion() ? "calm" : "full");
    }

    const plain = rtl.render(h(Probe));
    assert.equal(plain.container.textContent, "full");
    plain.unmount();

    const provided = rtl.render(
      h(ReducedMotionContext.Provider, { value: true }, h(Probe)),
    );
    assert.equal(provided.container.textContent, "calm");
  });
});
