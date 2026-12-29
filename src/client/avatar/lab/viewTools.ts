// Character Lab view tools: draw the character in a debug look (wireframe,
// X-ray, normals) and show only the selected piece. The lab applies them to the
// doll's meshes each frame and puts every material and visibility back when
// they are off, so the character's own look is never edited.
import * as THREE from "three";
import { isMesh } from "../../world/guards.ts";

/** How the doll is drawn: normally, or in a debug look. */
export type ViewMode = "shaded" | "wireframe" | "xray" | "normals";

/** The view modes as the lab lists them. */
export const VIEW_MODES: readonly { id: ViewMode; label: string }[] = [
  { id: "shaded", label: "Shaded" },
  { id: "wireframe", label: "Wireframe" },
  { id: "xray", label: "X-ray" },
  { id: "normals", label: "Normals" },
];

/** Whether a value is one of VIEW_MODES' ids. */
export const isViewMode = (value: string): value is ViewMode =>
  VIEW_MODES.some((m) => m.id === value);

/** Applies and undoes the debug looks. Keeps one shared material per mode and
 * a record of every mesh it changed; call `dispose` when the lab closes. */
export class ViewTools {
  /**
   * What each touched mesh had before we changed it, and what we last wrote
   * (a different value later means something else changed it: its edits, its
   * LOD, "Show this piece", and that is the new original).
   */
  private readonly saved = new Map<
    THREE.Mesh,
    {
      material: THREE.Mesh["material"];
      visible: boolean;
      wroteMaterial: THREE.Mesh["material"];
      wroteVisible: boolean;
    }
  >();
  // the shared debug material for each non-shaded mode, made on first use
  private readonly overrides = new Map<ViewMode, THREE.Material>();

  /** The debug material for `mode` (wireframe lines, a faint additive X-ray, or the normals). */
  private override(mode: Exclude<ViewMode, "shaded">): THREE.Material {
    let material = this.overrides.get(mode);
    if (!material) {
      material =
        mode === "normals"
          ? new THREE.MeshNormalMaterial()
          : mode === "wireframe"
            ? new THREE.MeshBasicMaterial({ color: "#9ad1ff", wireframe: true })
            : new THREE.MeshBasicMaterial({
                color: "#7fd4ff",
                transparent: true,
                opacity: 0.18,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
              });
      this.overrides.set(mode, material);
    }
    return material;
  }

  /**
   * Draws `root`'s meshes in `mode`. With `only` set, just the meshes of that
   * edit key (a part, or one of its meshes) stay visible. Cheap enough to call
   * every frame: new meshes (parts that finish loading) are picked up as they
   * appear.
   */
  apply(root: THREE.Object3D, mode: ViewMode, only: string | null): void {
    if (mode === "shaded" && only === null) {
      this.restore();
      return;
    }
    root.traverse((o) => {
      if (!isMesh(o)) return;
      let was = this.saved.get(o);
      if (!was) {
        was = {
          material: o.material,
          visible: o.visible,
          wroteMaterial: o.material,
          wroteVisible: o.visible,
        };
        this.saved.set(o, was);
      }
      if (o.material !== was.wroteMaterial) was.material = o.material;
      if (o.visible !== was.wroteVisible) was.visible = o.visible;
      was.wroteMaterial =
        mode === "shaded" ? was.material : this.override(mode);
      was.wroteVisible =
        was.visible &&
        (only === null ||
          o.userData.appearancePart === only ||
          o.userData.appearanceKey === only);
      o.material = was.wroteMaterial;
      o.visible = was.wroteVisible;
    });
  }

  /** Puts every touched mesh back the way it was. */
  restore(): void {
    for (const [mesh, was] of this.saved) {
      mesh.material = was.material;
      mesh.visible = was.visible;
    }
    this.saved.clear();
  }

  /** Restores every mesh and frees the debug materials. */
  dispose(): void {
    this.restore();
    for (const material of this.overrides.values()) material.dispose();
    this.overrides.clear();
  }
}
