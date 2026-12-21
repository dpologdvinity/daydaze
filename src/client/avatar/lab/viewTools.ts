// Character Lab view tools: draw the character in a debug look (wireframe,
// X-ray, normals) and show only the selected piece. The lab applies them to the
// doll's meshes each frame and puts every material and visibility back when
// they are off, so the character's own look is never edited.
import * as THREE from "three";
import { isMesh } from "../../world/guards.ts";

export type ViewMode = "shaded" | "wireframe" | "xray" | "normals";

export const VIEW_MODES: readonly { id: ViewMode; label: string }[] = [
  { id: "shaded", label: "Shaded" },
  { id: "wireframe", label: "Wireframe" },
  { id: "xray", label: "X-ray" },
  { id: "normals", label: "Normals" },
];

/** Whether a value is one of VIEW_MODES' ids. */
export const isViewMode = (value: string): value is ViewMode =>
  VIEW_MODES.some((m) => m.id === value);

export class ViewTools {
  /** What each touched mesh had before we changed it. */
  private readonly saved = new Map<
    THREE.Mesh,
    { material: THREE.Mesh["material"]; visible: boolean }
  >();
  private readonly overrides = new Map<ViewMode, THREE.Material>();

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
        was = { material: o.material, visible: o.visible };
        this.saved.set(o, was);
      }
      o.material = mode === "shaded" ? was.material : this.override(mode);
      o.visible =
        only === null ||
        (was.visible &&
          (o.userData.appearancePart === only ||
            o.userData.appearanceKey === only));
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

  dispose(): void {
    this.restore();
    for (const material of this.overrides.values()) material.dispose();
    this.overrides.clear();
  }
}
