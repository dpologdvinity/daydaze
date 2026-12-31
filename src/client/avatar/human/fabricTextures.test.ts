// Tests the garment-fitted fabric cache in fabricTextures.ts: clones are shared
// per geometry and evicted (and disposed) when that geometry is disposed (#1847).
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { installDom } from "../../test-dom.ts";

describe("fabricMapsFor eviction", () => {
  let restore: () => void;
  let THREE: typeof import("three");
  let fabricMapsFor: typeof import("./fabricTextures.ts").fabricMapsFor;

  before(async () => {
    restore = installDom(); // the loader and the painted fabrics need a document
    THREE = await import("three");
    ({ fabricMapsFor } = await import("./fabricTextures.ts"));
  });
  after(() => restore());

  const geometry = () => new THREE.PlaneGeometry(1, 1);

  it("returns null for an unknown fabric", () => {
    assert.equal(fabricMapsFor("no-such-fabric", geometry()), null);
  });

  it("shares one fitted set per geometry, with a normal map for file fabrics", () => {
    const g = geometry();
    const a = fabricMapsFor("denim", g);
    assert.ok(a?.normalMap);
    assert.equal(fabricMapsFor("denim", g), a);
    assert.notEqual(fabricMapsFor("denim", geometry()), a);
  });

  it("disposes the clones and rebuilds after the geometry is disposed", () => {
    for (const id of ["denim", "plaid"]) {
      const g = geometry();
      const first = fabricMapsFor(id, g);
      assert.ok(first);
      let disposed = 0;
      first.map.addEventListener("dispose", () => disposed++);
      first.normalMap?.addEventListener("dispose", () => disposed++);
      g.dispose();
      assert.equal(disposed, first.normalMap ? 2 : 1, id);
      assert.notEqual(fabricMapsFor(id, g), first, id);
    }
  });
});
