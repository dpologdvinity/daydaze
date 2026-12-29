// A doll's glasses: one of the frames fitted to her face in Blender
// (art/doll/blender/eyewear.py, glasses-<style>[-m].glb), re-bound to her
// head and tinted for the look's frame color and lens tint, so any frame is
// clear glasses or sunglasses. The frame keeps the face's shape keys, so it
// widens with her face sliders (the doll drives them through onMeshes).
// Glasses are a few pixels past the LOD distance, so far dolls hide them.
// Mounted by `HumanDoll.tsx`; the model URL is `glassesUrl.ts`.

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  FRAME_COLORS,
  LENSES,
  type Makeup,
} from "../../../game/avatar/look.ts";
import { isSkinnedMesh } from "../../world/guards.ts";
import { glassesUrl } from "./glassesUrl.ts";

/** A glasses frame style (any but "none"). */
type Style = Exclude<Makeup["glasses"], "none">;

// Frame colors that are polished metal (the rest are acetate).
const METAL_FRAMES = new Set<Makeup["frameColor"]>([
  "gold",
  "silver",
  "rose-gold",
]);

/** The frame material: polished metal, or acetate (a clear one shows through).
 * A new material each call; the caller disposes it. */
function frameMaterial(color: Makeup["frameColor"]): THREE.Material {
  const swatch = FRAME_COLORS.find((c) => c.id === color)?.swatch ?? "#141414";
  const metal = METAL_FRAMES.has(color);
  return new THREE.MeshStandardMaterial({
    name: "frame",
    color: swatch,
    metalness: metal ? 0.9 : 0,
    roughness: metal ? 0.22 : 0.32,
    transparent: color === "clear",
    opacity: color === "clear" ? 0.55 : 1,
  });
}

/** The lens material: how see-through each lens is (clear glass, tinted, or
 * mirrored). A new material each call; the caller disposes it. */
function lensMaterial(lens: Makeup["lens"]): THREE.Material {
  const swatch = LENSES.find((l) => l.id === lens)?.swatch ?? "#e8eef2";
  const mirror = lens === "gold-mirror" || lens === "silver-mirror";
  return new THREE.MeshStandardMaterial({
    name: "lens",
    color: swatch,
    // part metal: a full mirror shows only its reflections, black in a room
    // with no environment map
    metalness: mirror ? 0.55 : 0.1,
    roughness: mirror ? 0.12 : 0.06,
    transparent: true,
    opacity: lens === "clear" ? 0.16 : mirror ? 0.94 : 0.78,
    // a fade lens is darker at the top (vertex alpha, set per vertex below)
    vertexColors: lens === "gradient-brown",
    depthWrite: false,
  });
}

/** A copy of the lens geometry with per-vertex alpha for a fade lens: most
 * opaque (1.0) at its top, light (0.3) at its bottom. The caller disposes the copy. */
function fade(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = geometry.clone();
  const pos = out.getAttribute("position");
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    lo = Math.min(lo, pos.getY(i));
    hi = Math.max(hi, pos.getY(i));
  }
  const rgba = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - lo) / Math.max(hi - lo, 1e-6);
    rgba.set([1, 1, 1, 0.3 + 0.7 * t], i * 4);
  }
  out.setAttribute("color", new THREE.BufferAttribute(rgba, 4));
  return out;
}

/**
 * Her glasses: `style` fitted for her body (`suffix`), re-bound to `bones`,
 * in `frameColor` with `lens`. `far` hides them past the LOD distance, and
 * `onMeshes` hands the meshes to the doll so her face sliders reach them (and
 * is called with null on unmount). `style` must not be "none". The frame and
 * lens materials and any fade geometry are this component's own and are
 * disposed on unmount.
 */
export function Glasses({
  style,
  frameColor,
  lens,
  suffix,
  bones,
  far,
  onMeshes,
}: {
  style: Style;
  frameColor: Makeup["frameColor"];
  lens: Makeup["lens"];
  suffix: string;
  bones: Map<string, THREE.Bone>;
  far: { current: boolean };
  onMeshes: (meshes: THREE.Mesh[] | null, lift: number) => void;
}) {
  const { scene } = useGLTF(glassesUrl(style, suffix));
  const built = useMemo(() => {
    const group = new THREE.Group();
    const frame = frameMaterial(frameColor);
    const glass = lensMaterial(lens);
    const meshes: THREE.SkinnedMesh[] = [];
    const own: THREE.BufferGeometry[] = [];
    scene.traverse((o) => {
      if (!isSkinnedMesh(o)) return;
      const mesh = o.clone();
      mesh.bind(
        new THREE.Skeleton(
          o.skeleton.bones.map((b) => bones.get(b.name) ?? b),
          o.skeleton.boneInverses,
        ),
        o.bindMatrix,
      );
      if (lens === "gradient-brown") {
        mesh.geometry = fade(o.geometry);
        own.push(mesh.geometry);
      }
      // the frame and lens parts come as their own materials, told apart by name
      // ("lens*" is the lens, anything else the frame)
      const old = Array.isArray(o.material) ? o.material : [o.material];
      const next = old.map((m) => (m.name.startsWith("lens") ? glass : frame));
      mesh.material = next.length === 1 && next[0] ? next[0] : next;
      mesh.morphTargetInfluences?.fill(0);
      mesh.frustumCulled = false;
      // after the face, so the lenses draw over the eyes behind them
      mesh.renderOrder = 1;
      group.add(mesh);
      meshes.push(mesh);
    });
    return { group, meshes, materials: [frame, glass], own };
  }, [scene, bones, frameColor, lens]);
  useEffect(() => {
    onMeshes(built.meshes, 0);
    return () => {
      onMeshes(null, 0);
      for (const m of built.materials) m.dispose();
      for (const g of built.own) g.dispose();
      for (const mesh of built.meshes) mesh.skeleton.dispose();
    };
  }, [built, onMeshes]);
  useFrame(() => {
    const show = !far.current;
    if (built.group.visible !== show) built.group.visible = show;
  });
  return <primitive object={built.group} />;
}
