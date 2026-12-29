// A doll's mesh eyelashes: one of MakeHuman's CC0 lash proxies fitted to her
// face in Blender (art/doll/blender/eyelashes.py, lashes-<style>[-m].glb),
// re-bound to her head and tinted with the look's mascara color. The mesh
// keeps the face's shape keys, so it follows the eye and lid sliders (the doll
// drives them through onMeshes). The strand styles are plain geometry; the two
// classic cards carry their own alpha texture, kept crisp by addLashCoverage.
// Far dolls hide them: the painted card is hidden too, but the far body's
// face has no lashes at that distance. Mounted by `HumanDoll.tsx` for the
// mesh lash styles; the painted lashes are in `faceCanvas.ts`.

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  isColor,
  LASH_COLORS,
  type Makeup,
  type MeshLashId,
} from "../../../game/avatar/look.ts";
import { isSkinnedMesh } from "../../world/guards.ts";
import { addLashCoverage } from "./skinShading.ts";

/** The model of a mesh lash style, for the woman ("") or the man ("-m"). */
export function lashMeshUrl(style: MeshLashId, suffix: string): string {
  return `/models/doll/lashes-${style}${suffix}.glb`;
}

/** The default black mascara swatch, and the dark brown-black strands wear instead: pure black reads as paint. */
const DEFAULT_BLACK = "#0d0609";
const STRAND_BLACK = "#140c0a";

/** The mascara color ("#rrggbb") of a look: a custom hex as-is, a picked
 * swatch id's color, or the default black for an unknown id. */
export function lashTint(lashColor: Makeup["lashColor"]): string {
  return isColor(lashColor)
    ? lashColor
    : (LASH_COLORS.find((c) => c.id === lashColor)?.swatch ?? DEFAULT_BLACK);
}

/**
 * Her mesh lashes: `style` fitted for her body (`suffix`), re-bound to
 * `bones` and tinted `color` (a "#rrggbb"). `far` hides them past the LOD
 * distance and `onMeshes` hands the meshes to the doll so her face sliders
 * reach them (null on unmount). The lash materials are this component's own
 * and disposed on unmount.
 */
export function LashMesh({
  style,
  color,
  suffix,
  bones,
  far,
  onMeshes,
}: {
  style: MeshLashId;
  color: string;
  suffix: string;
  bones: Map<string, THREE.Bone>;
  far: { current: boolean };
  onMeshes: (meshes: THREE.Mesh[] | null, lift: number) => void;
}) {
  const { scene } = useGLTF(lashMeshUrl(style, suffix));
  const built = useMemo(() => {
    const group = new THREE.Group();
    const meshes: THREE.SkinnedMesh[] = [];
    const materials: THREE.Material[] = [];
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
      // a classic card brings its alpha texture; strands are solid
      const source = Array.isArray(o.material) ? o.material[0] : o.material;
      const map =
        source instanceof THREE.MeshStandardMaterial ? source.map : null;
      const material = new THREE.MeshStandardMaterial({
        name: "lash",
        // black mascara on strands is a dark brown-black; any other
        // swatch or custom color is used as picked
        color:
          map || color.toLowerCase() !== DEFAULT_BLACK ? color : STRAND_BLACK,
        map,
        roughness: 0.6,
        metalness: 0,
        // the strands are open triangles: both faces draw
        side: THREE.DoubleSide,
        ...(map ? { alphaTest: 0.4, alphaToCoverage: true } : {}),
      });
      if (map) {
        material.onBeforeCompile = (shader) => {
          shader.fragmentShader = addLashCoverage(shader.fragmentShader);
        };
        material.customProgramCacheKey = () => "doll-lashes";
      }
      materials.push(material);
      mesh.material = material;
      mesh.morphTargetInfluences?.fill(0);
      mesh.frustumCulled = false;
      group.add(mesh);
      meshes.push(mesh);
    });
    return { group, meshes, materials };
  }, [scene, bones, color]);
  useEffect(() => {
    onMeshes(built.meshes, 0);
    return () => {
      onMeshes(null, 0);
      for (const m of built.materials) m.dispose();
      for (const mesh of built.meshes) mesh.skeleton.dispose();
    };
  }, [built, onMeshes]);
  useFrame(() => {
    const show = !far.current;
    if (built.group.visible !== show) built.group.visible = show;
  });
  return <primitive object={built.group} />;
}
