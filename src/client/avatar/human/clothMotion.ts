// Secondary motion on the doll's existing fitted, skinned geometry. Four
// two-link spring panels fan out gently below the garment's attachment.
// Legacy GLBs are identified by the same skirt catalog used by Blender;
// future exports carry their own clothSpring extra.
import * as THREE from "three";
import { ClothSpring } from "../../../game/avatar/clothSpring.ts";
import { BONE } from "./anims.ts";

type Profile = "skirt" | "fur" | "hair";

// Kept for the garments exported before the clothSpring extra was introduced.
const SKIRTS = new Set([
  "bottom-asymmetrical-skirt",
  "bottom-black-mini",
  "bottom-boho-skirt",
  "bottom-brown-mini",
  "bottom-callharvey3d-harvey-pskirt01",
  "bottom-denim-mini",
  "bottom-denim-skirt",
  "bottom-disco-mini",
  "bottom-elvs-asymmetrical-skirt",
  "bottom-elvs-disco-mini-skirt",
  "bottom-elvs-gored-midi-skirt",
  "bottom-elvs-pencil-skirt",
  "bottom-elvs-pleated-plaid-mini-skirt",
  "bottom-elvs-sarong-cover-up",
  "bottom-fitted-pencil-skirt",
  "bottom-frankyaye-mini-skirt-01",
  "bottom-frankyaye-mini-skirt-02",
  "bottom-full-maxi-skirt",
  "bottom-kiki-skirt",
  "bottom-lace-ruffle-skirt",
  "bottom-low-mini-skirt",
  "bottom-maxi-skirt",
  "bottom-midi-skirt",
  "bottom-mini-skirt-one",
  "bottom-mini-skirt-three",
  "bottom-mini-skirt-two",
  "bottom-mtknife-low-mini-skirt",
  "bottom-mtknife-pleated-mini-skirt",
  "bottom-plaid-mini",
  "bottom-pleated-mini",
  "bottom-pleated-skirt",
  "bottom-polka-dot-skirt",
  "bottom-punkduck-black-mini-skirt",
  "bottom-punkduck-jeans-skirt",
  "bottom-punkduck-retro-polka-dot-skirt",
  "bottom-punkduck-skirt-native-american-fashion",
  "bottom-ruffle-skirt",
  "bottom-sailor-skirt",
  "bottom-satin-mini",
  "bottom-scsouza-mini-denin-skirt",
  "bottom-tennis-skirt",
  "bottom-tiered-mini",
  "bottom-tiered-skirt",
  "bottom-toigo-long-full-skirt",
  "bottom-toigo-skirt-with-lace-ruffle",
  "bottom-toigo-tiered-mini-skirt",
  "bottom-toigo-tiered-skirt",
  "dress-aethelraed-flapper-dress",
  "dress-babydoll-dress",
  "dress-ballgown",
  "dress-cocktail-dress",
  "dress-cut-out-dress",
  "dress-elvs-crochet-baby-doll",
  "dress-elvs-double-handkerchief-halter-dress",
  "dress-elvs-fashion-stylized-qipoa",
  "dress-elvs-frilled-party-dress",
  "dress-elvs-fringe-hippy-dress",
  "dress-elvs-fringe-leather-dress",
  "dress-elvs-fringe-off-shoulder-dress",
  "dress-elvs-goddess-dress1",
  "dress-elvs-goddess-dress2",
  "dress-elvs-goddess-dress3",
  "dress-elvs-goddess-dress4",
  "dress-elvs-goddess-dress5",
  "dress-elvs-goddess-dress6",
  "dress-elvs-goddess-dress7",
  "dress-elvs-goddess-dress8",
  "dress-elvs-halter-dress-knee-length",
  "dress-elvs-halter-dress-long",
  "dress-elvs-halter-dress-mini",
  "dress-elvs-halter-dress-tiered",
  "dress-elvs-simple-60s-dress",
  "dress-elvs-simple-fashion-dress-1",
  "dress-elvs-simple-fashion-dress-2",
  "dress-evening-gown",
  "dress-fashion-dress",
  "dress-flapper-dress",
  "dress-halter-dress",
  "dress-halter-gown",
  "dress-high-neck-dress",
  "dress-hoodie-dress",
  "dress-keyhole-dress",
  "dress-midi-halter-dress",
  "dress-mindfront-ballet-dress-the-swan",
  "dress-mindfront-f-dress-01",
  "dress-mindfront-f-dress-02",
  "dress-mindfront-f-dress-03",
  "dress-mindfront-f-dress-04",
  "dress-mindfront-f-dress-05",
  "dress-mindfront-f-dress-06",
  "dress-mindfront-f-dress-07",
  "dress-mindfront-f-dress-08",
  "dress-mindfront-f-dress-09",
  "dress-mindfront-f-dress-10",
  "dress-mindfront-f-dress-11",
  "dress-mindfront-kimono",
  "dress-mini-dress-one",
  "dress-mini-dress-three",
  "dress-mini-dress-two",
  "dress-mini-halter-dress",
  "dress-puff-sleeve-maxi",
  "dress-punkduck-black-cocktail-dress",
  "dress-punkduck-evening-gown",
  "dress-punkduck-figure-skating-dress",
  "dress-punkduck-medieval-dress",
  "dress-punkduck-middle-length-qipao",
  "dress-punkduck-tube-dress",
  "dress-ruffle-sundress",
  "dress-santa-dress",
  "dress-sequin-bodycon",
  "dress-sequin-gown",
  "dress-shift-dress",
  "dress-sixties-dress",
  "dress-skater-dress",
  "dress-strapless-ruffle-dress",
  "dress-sundress",
  "dress-tennis-dress",
  "dress-tiered-dress",
  "dress-toigo-bodice-dress-with-lace-ruffle-skirt",
  "dress-toigo-camisole-dress-with-full-skirt",
  "dress-toigo-cut-out-dress",
  "dress-toigo-dress-with-tiered-skirt",
  "dress-toigo-halter-dress-knee-length",
  "dress-toigo-halter-dress-midi",
  "dress-toigo-halter-dress-with-fluted-skirt",
  "dress-toigo-keyhole-neck-dress",
  "dress-toigo-shift-dress",
  "dress-toigo-strapless-ruffle-top-dress",
  "dress-tube-dress",
  "dress-vintage-sweater-dress",
  "dress-wdg-mycenaean-tunic",
]);

export function clothProfile(
  url: string,
  extra: unknown,
  hair: boolean,
): Profile | null {
  if (hair) return "hair";
  if (extra === "skirt" || extra === "fur") return extra;
  const stem = (url.split("/").pop() ?? "").replace(
    /(?:-m)?(?:-hi)?\.glb$/,
    "",
  );
  if (SKIRTS.has(stem)) return "skirt";
  if (stem === "outer-fur-jacket" || stem === "outer-fur-wrap") return "fur";
  return null;
}

/** Uniforms for one garment or hair profile, shared by its color and shadow
 * passes. Each link's components are front, right, back and left travel. */
class PanelMotion {
  readonly middle = { value: new THREE.Vector4(0, 0, 0, 0) };
  readonly tip = { value: new THREE.Vector4(0, 0, 0, 0) };
  private readonly panels = Array.from({ length: 4 }, () => new ClothSpring());
  private running = false;

  /** Walk/run/dance phase drives the panels; a pose can reset the chain
   * before sitting, swimming or reduced-motion playback. */
  step(dt: number, phase: number, strength: number, enabled: boolean): void {
    // A distant doll holds zero displacement without repeatedly resetting all
    // its links on the thinned frame loop.
    if (!enabled && !this.running) return;
    this.running = enabled;
    for (let i = 0; i < this.panels.length; i++) {
      const panel = this.panels[i];
      if (!panel) continue;
      if (enabled)
        panel.step(
          dt,
          strength * (0.5 + 0.5 * Math.cos(phase + (i * Math.PI) / 2)),
        );
      else panel.reset();
      this.middle.value.setComponent(i, Math.max(0, panel.middle));
      this.tip.value.setComponent(i, Math.max(0, panel.tip));
    }
  }
}

/** Each worn skirt/dress, fur trim and long-hair profile has its own
 * chains. Their different phase offsets and drive strengths keep an outfit's
 * loose parts from moving in unison. */
export class ClothMotion {
  readonly skirt = new PanelMotion();
  readonly fur = new PanelMotion();
  readonly hair = new PanelMotion();
  readonly ponyX = new ClothSpring();
  readonly ponyZ = new ClothSpring();

  step(dt: number, phase: number, strength: number, enabled: boolean): void {
    this.skirt.step(dt, phase, strength, enabled);
    this.fur.step(dt, phase + Math.PI / 3, strength * 0.65, enabled);
    this.hair.step(dt, phase - Math.PI / 4, strength * 0.85, enabled);
  }
}

/** Cached attributes are in the unskinned, quantized mesh coordinates. The
 * common rest skin matrix includes the GLB's dequantization transform. */
function preparePanels(src: THREE.SkinnedMesh, profile: Profile): boolean {
  const geometry = src.geometry;
  if (geometry.getAttribute("aClothDirection")) return true;
  const first = src.skeleton.bones[0];
  const inverse = src.skeleton.boneInverses[0];
  const anchor = src.skeleton.bones.find(
    (bone) =>
      bone.name ===
      (profile === "hair"
        ? BONE.head
        : profile === "fur"
          ? BONE.spine2
          : BONE.hips),
  );
  const position = geometry.getAttribute("position");
  if (!first || !inverse || !anchor || !position) return false;
  const rest = src.bindMatrixInverse
    .clone()
    .multiply(first.matrixWorld)
    .multiply(inverse)
    .multiply(src.bindMatrix);
  const linear = new THREE.Matrix3().setFromMatrix4(rest);
  if (Math.abs(linear.determinant()) < 1e-10) return false;
  linear.invert();
  const root = anchor
    .getWorldPosition(new THREE.Vector3())
    .applyMatrix4(src.matrixWorld.clone().invert());
  const point = new THREE.Vector3();
  const delta = new THREE.Vector3();
  const direction = new Float32Array(position.count * 4);
  const panels = new Float32Array(position.count * 4);
  // Outward travel is intentionally small: the authored skinning still
  // handles the thighs, and zero weight at the attachment leaves it fixed.
  const reach = profile === "hair" ? 0.34 : profile === "fur" ? 0.2 : 0.32;
  const travel = profile === "hair" ? 0.014 : profile === "fur" ? 0.012 : 0.032;
  let active = false;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(rest);
    const depth = THREE.MathUtils.clamp(
      (root.y - point.y - 0.08) / reach,
      0,
      1,
    );
    const x = point.x - root.x;
    const z = point.z - root.z;
    const radius = Math.hypot(x, z);
    if (depth <= 0 || radius < 0.025) continue;
    active = true;
    // The four adjacent panels share vertices continuously along diagonals.
    const sum = Math.abs(x) + Math.abs(z);
    panels[i * 4] = Math.max(0, z) / sum;
    panels[i * 4 + 1] = Math.max(0, x) / sum;
    panels[i * 4 + 2] = Math.max(0, -z) / sum;
    panels[i * 4 + 3] = Math.max(0, -x) / sum;
    delta
      .set(x / radius, 0, z / radius)
      .multiplyScalar(travel * depth * depth)
      .applyMatrix3(linear);
    direction[i * 4] = delta.x;
    direction[i * 4 + 1] = delta.y;
    direction[i * 4 + 2] = delta.z;
    direction[i * 4 + 3] = depth;
  }
  if (!active) return false;
  geometry.setAttribute(
    "aClothDirection",
    new THREE.BufferAttribute(direction, 4),
  );
  geometry.setAttribute("aClothPanels", new THREE.BufferAttribute(panels, 4));
  return true;
}

/** Add the same spring displacement before skinning in both color and shadow
 * shaders. It composes with the existing fabric and hair material hooks. */
function springShader(material: THREE.Material, motion: PanelMotion) {
  const previous = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "|cloth-spring";
  material.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer);
    shader.uniforms.clothMiddle = motion.middle;
    shader.uniforms.clothTip = motion.tip;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
      attribute vec4 aClothDirection;
      attribute vec4 aClothPanels;
      uniform vec4 clothMiddle;
      uniform vec4 clothTip;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      float clothTravel = dot(aClothPanels, mix(clothMiddle, clothTip, aClothDirection.w));
      transformed += aClothDirection.xyz * clothTravel;`,
      );
  };
}

/** Only the near meshes receive spring panels; far atlas meshes retain
 * their existing geometry, material, and draw-call budget. */
export function attachClothMotion(
  mesh: THREE.SkinnedMesh,
  src: THREE.SkinnedMesh,
  mat: THREE.Material,
  profile: Profile,
  motion: ClothMotion,
): THREE.MeshDepthMaterial | null {
  if (!preparePanels(src, profile)) return null;
  springShader(mat, motion[profile]);
  const depth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  if (
    mat instanceof THREE.MeshStandardMaterial ||
    mat instanceof THREE.MeshBasicMaterial
  ) {
    depth.map = mat.map;
    depth.alphaMap = mat.alphaMap;
    depth.alphaTest = mat.alphaTest;
    depth.side = mat.side;
  }
  springShader(depth, motion[profile]);
  mesh.customDepthMaterial = depth;
  return depth;
}
