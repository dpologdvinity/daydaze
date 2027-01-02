// Bake the chosen clothing clearance into an individual jewelry mesh before
// merging its material bucket. The cached GLTF and body slider targets remain
// untouched, and a choker and pendant can use different fitting keys together.
import { Float32BufferAttribute, type SkinnedMesh } from "three";
import type { JewelryFit } from "../../../game/avatar/jewelryFit.ts";

/** Select a relative glTF fit target by name and add its delta to a private
 * geometry copy. Fit keys on the copy remain at weight zero: the geometry
 * already carries the displacement, while body shape sliders remain live. */
export function applyJewelryFit(
  mesh: SkinnedMesh,
  fit: JewelryFit | null,
  scale = 1,
  verticalOffset = 0,
) {
  if (fit === null || !mesh.geometry.morphTargetsRelative) return;
  const key = mesh.morphTargetDictionary?.[fit];
  if (key === undefined || !mesh.geometry.morphAttributes.position?.[key])
    return;
  const geometry = mesh.geometry.clone();
  for (const kind of ["position", "normal"] as const) {
    const base = geometry.getAttribute(kind);
    const delta = geometry.morphAttributes[kind]?.[key];
    if (!base || !delta) continue;
    const positions = new Float32Array(base.count * 3);
    for (let i = 0; i < base.count; i++) {
      for (let c = 0; c < 3; c++)
        positions[i * 3 + c] =
          base.getComponent(i, c) +
          delta.getComponent(i, c) * scale +
          (kind === "position" && c === 1 ? verticalOffset : 0);
    }
    geometry.setAttribute(kind, new Float32BufferAttribute(positions, 3));
  }
  // Bounds on the private geometry must reflect the displaced base mesh.
  geometry.boundingBox = null;
  geometry.boundingSphere = null;
  mesh.geometry = geometry;
  mesh.morphTargetInfluences?.fill(0);
  mesh.userData.ownGeometry = true;
}
