// Focused unit test for the Dome's ring truss geometry built by buildDome().

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { installDom } from "../../../test-dom.ts";
import { buildDome, roofTextures } from "./build.ts";

describe("buildDome ring truss", () => {
  let restore: (() => void) | undefined;
  before(() => {
    restore = installDom();
    const origCreateElement = document.createElement.bind(document);
    const baseCtx: Record<string, unknown> = {
      measureText: () => ({ width: 10 }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
    };
    const fakeCtx = new Proxy(baseCtx, {
      get(target, prop) {
        if (typeof prop === "string" && prop in target) return target[prop];
        return () => {};
      },
    });
    const patchedCreateElement: typeof document.createElement = (
      tag: string,
      options?: ElementCreationOptions,
    ) => {
      const el = origCreateElement(tag, options);
      if (tag === "canvas") {
        Object.defineProperty(el, "getContext", {
          value: () => fakeCtx,
        });
      }
      return el;
    };
    document.createElement = patchedCreateElement;
    const prevRestore = restore;
    restore = () => {
      document.createElement = origCreateElement;
      prevRestore();
    };
  });
  after(() => {
    restore?.();
  });

  it("orients all 24 ring truss segments tangent to the ring", () => {
    const group = buildDome();
    const center = new THREE.Vector3();
    const v = new THREE.Vector3();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const axis = new THREE.Vector3();
    const radial = new THREE.Vector3();

    let count = 0;

    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (!(obj.geometry instanceof THREE.BufferGeometry)) return;
      const pos: unknown = obj.geometry.getAttribute("position");
      if (!(pos instanceof THREE.BufferAttribute)) return;
      // Each non-indexed BoxGeometry has 36 vertices.
      for (let start = 0; start + 36 <= pos.count; start += 36) {
        center.set(0, 0, 0);
        for (let i = 0; i < 36; i++) {
          v.fromBufferAttribute(pos, start + i);
          center.add(v);
        }
        center.divideScalar(36);
        if (
          Math.abs(center.y - 9.5) < 1e-3 &&
          Math.abs(Math.hypot(center.x, center.z) - 11) < 1e-3
        ) {
          count++;
          // Find the direction with the largest horizontal span (the long axis).
          let maxDistSq = -1;
          axis.set(0, 0, 0);
          for (let i = 0; i < 36; i++) {
            a.fromBufferAttribute(pos, start + i);
            for (let j = i + 1; j < 36; j++) {
              b.fromBufferAttribute(pos, start + j);
              const d = a.distanceToSquared(b);
              if (d > maxDistSq) {
                maxDistSq = d;
                axis.subVectors(b, a);
              }
            }
          }
          // Project out vertical height (0.3 m); width (0.18 m) is tiny vs length (~2.9 m).
          axis.y = 0;
          axis.normalize();
          radial.set(center.x, 0, center.z).normalize();
          assert.ok(
            Math.abs(axis.dot(radial)) < 0.1,
            `segment at (${center.x.toFixed(2)}, ${center.z.toFixed(2)}) long axis should be perpendicular to radius (dot=${axis.dot(radial).toFixed(4)})`,
          );
        }
      }
    });

    assert.equal(count, 24, "expected 24 ring truss segments");
  });

  it("roofTextures draws a gray map and a glow map that tile 6 by 3", () => {
    const { map, glow } = roofTextures();
    assert.deepEqual(map.repeat.toArray(), [6, 3]);
    assert.deepEqual(glow.repeat.toArray(), [6, 3]);
    assert.notEqual(map, glow);
  });
});
