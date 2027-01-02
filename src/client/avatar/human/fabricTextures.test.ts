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

  it("only loads color on low detail, and shares it with high detail", () => {
    const g = geometry();
    const low = fabricMapsFor("fur", g, false);
    const high = fabricMapsFor("fur", g);
    assert.ok(low && high);
    assert.equal(low.normalMap, null);
    assert.equal(low.surfaceMap, null);
    assert.ok(high.normalMap && high.surfaceMap);
    assert.equal(low.map.source, high.map.source);
    assert.notEqual(low, high);
    assert.equal(fabricMapsFor("fur", g, false), low);
  });

  it("shares the satin and silk images with distinct finishes and tile sizes", () => {
    const g = geometry();
    const satin = fabricMapsFor("satin", g);
    const silk = fabricMapsFor("silk", g);
    assert.ok(satin && silk);
    assert.equal(satin.map.source, silk.map.source);
    assert.equal(satin.normalMap?.source, silk.normalMap?.source);
    assert.equal(satin.surfaceMap?.source, silk.surfaceMap?.source);
    assert.notDeepEqual(satin.feel, silk.feel);
    assert.notEqual(satin.map.repeat.x, silk.map.repeat.x);
  });

  it("disposes the clones and rebuilds after the geometry is disposed", () => {
    for (const id of ["denim", "plaid", "fur"]) {
      const g = geometry();
      const first = fabricMapsFor(id, g);
      assert.ok(first);
      let disposed = 0;
      first.map.addEventListener("dispose", () => disposed++);
      first.normalMap?.addEventListener("dispose", () => disposed++);
      first.surfaceMap?.addEventListener("dispose", () => disposed++);
      g.dispose();
      assert.equal(
        disposed,
        1 +
          Number(Boolean(first.normalMap)) +
          Number(Boolean(first.surfaceMap)),
        id,
      );
      assert.notEqual(fabricMapsFor(id, g), first, id);
    }
  });
});
