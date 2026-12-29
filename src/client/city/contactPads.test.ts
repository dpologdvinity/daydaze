// Tests for the Performance tier's contact pads: one hidden, empty instanced
// mesh per kind, textured with a soft blob drawn on a 64 px canvas.
import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { contactPads, PAD_LIFT } from "./contactPads.ts";

// Read per test: with one shared process the global may change between files.
let realDocument: PropertyDescriptor | undefined;

/** Installs a minimal `document` whose canvas hands back `ctx` (or none). */
function fakeDocument(ctx: object | null): void {
  realDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => canvas },
  });
}

describe("contactPads", () => {
  afterEach(() => {
    if (realDocument)
      Object.defineProperty(globalThis, "document", realDocument);
    else Reflect.deleteProperty(globalThis, "document");
  });

  test("builds a hidden, empty, never-culled instanced mesh of the asked capacity", () => {
    const stops: number[] = [];
    const filled: number[][] = [];
    fakeDocument({
      createRadialGradient: () => ({
        addColorStop: (at: number) => stops.push(at),
      }),
      fillRect: (...r: number[]) => filled.push(r),
      set fillStyle(_v: unknown) {},
    });
    const { mesh, material } = contactPads(12);
    assert.equal(mesh.instanceMatrix.count, 12);
    assert.equal(mesh.count, 0);
    assert.equal(mesh.visible, false);
    assert.equal(mesh.frustumCulled, false);
    assert.equal(material.transparent, true);
    assert.equal(material.depthWrite, false);
    assert.deepEqual(stops, [0, 0.45, 1]);
    assert.deepEqual(filled, [[0, 0, 64, 64]]);
    assert.ok(PAD_LIFT > 0);
  });

  test("throws a clear error when the canvas has no 2d context", () => {
    fakeDocument(null);
    assert.throws(() => contactPads(1), /no 2d context/);
  });
});
