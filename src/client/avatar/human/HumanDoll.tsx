// The 3D human doll: loads the skinned glTF body, then drives its clips, face
// makeup, shoes, piercings and prosthetics from a `Look` and the current mood.
// Mounted by `../Doll.tsx` (which shows the toon doll while this suspends) for
// the player, NPCs, peers and the closet preview. Layout of this file: the
// overlay of constants and per-doll scratch, `partsFor` (which files a look
// wears), `useBody` (the shared body with its skin, eye and lash materials),
// the hair, cloth and part builders (`hairShine`, `hairMaterial`, `Part`,
// `Garments`, `buildPart`), then the `HumanDoll` component whose frame loop
// plays clips, built poses, gaze, expressions and shape keys. Related files in
// this folder: `anims.ts` (clips), `faceCanvas.ts` (painted face), accessories.
import savedAppearance from "../appearance.json?raw";
import { AppearanceEdits, type AppearancePart } from "../appearanceEdits.ts";
import {
  bodyWithBaseline,
  parseAppearance,
  EMPTY_APPEARANCE,
  type AppearanceSettings,
} from "../appearanceSettings.ts";
import { useGLTF, useTexture } from "@react-three/drei";
import { afterSceneReady } from "../../world/ready.ts";
import { isJumpClip } from "../../world/jump.ts";
import {
  useFrame,
  useThree,
  type RootState,
  type ThreeElements,
} from "@react-three/fiber";
import { HIDDEN_BONES, Prosthetics } from "./Prosthetics.tsx";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { couplePoseAt, type CoupleRole } from "../../../game/dance/couple.ts";
import { pairNow } from "../pairClock.ts";
import {
  applyReach,
  faceDepth,
  faceHeight,
  leanIn,
  reachFor,
} from "../../../game/dance/reach.ts";
import {
  stillClipsOf,
  createPose,
  danceMove,
  eyesShut,
  poseAt,
  type DanceMoveId,
  type Pose,
} from "../../../game/dance/moves.ts";
import {
  MAN_STRIDE,
  MOVING,
  captureClipFor,
  clipOf,
  pickClip,
  type Play,
} from "../../../game/dance/clips.ts";
import {
  DEFAULT_FACE,
  FACE_SLIDERS,
  encodeFace,
  decodeFace,
  bodyOf,
  hairModelOf,
  modelSuffix,
  limbsOf,
  LIMB_SPOTS,
  faceOf,
  seededFace,
  piercingsOf,
  seededMakeup,
  encodeMakeup,
  type Face,
  makeupOf,
  isMeshLash,
  type Look,
  shoesOf,
  SHOES,
  type Mood,
  type SwimLook,
  swimAssets,
} from "../../../game/avatar/look.ts";
import {
  garmentAsset,
  gripOf,
  liningOf,
  SLOTS,
  wearOf,
} from "../../../game/avatar/wardrobe.ts";
import { BoxingGloves } from "./BoxingGloves.tsx";
import { HandGrip } from "./grip.ts";
import { farEyeGeometry } from "./farEyes.ts";
import { getBuzz, getHangover, liveDrunk } from "../../effects/drunk.ts";
import { getMeters } from "../../effects/high.ts";
import {
  coldHeavyLid,
  coldRedEyes,
  coldStage,
  symptomsSuppressed,
  tissueReady,
} from "../../../game/health/cold.ts";
import { coldDesk } from "../../world/cold.ts";
import { ADULT_OK } from "../../adult.ts";
import {
  heavyLid,
  jawClench,
  peakBody,
  pupilDilation,
  redEyes,
  type Substance,
} from "../../../game/effects/substances.ts";
import { bodyFor } from "../../../game/effects/buzz.ts";
import { useReducedMotion } from "../../motion.ts";
import {
  DEFAULT_BODY,
  bodyScales,
  dollShapeKeys,
  type BodyShape,
} from "../../../game/avatar/body.ts";
import { pose, type Rig } from "../pose.ts";
import { highDetailUrl } from "./highDetail.ts";
import { hairTextureUrl } from "./hairTexture.ts";
import { useDetail, useGraphics } from "../../world/quality.ts";
import { dollLodRange } from "../../../game/city/lod.ts";
import { NPC_GAITS, gaitOf } from "../../../game/avatar/gaits.ts";
import { BUILT_STRIDE, walkPhaseRate } from "../../../game/dance/stride.ts";
import {
  danceRate,
  danceTime,
  syncOffset,
  type Tempo,
} from "../../../game/dance/sync.ts";
import { readDanceClock, type DanceClock } from "../danceClock.ts";
import {
  BONE,
  BuiltPose,
  clipsFor,
  loadAnims,
  loadPack,
  packsFor,
} from "./anims.ts";
import { IDLE_SLOT_SECONDS, idleSlot } from "../../../game/dance/idlePlan.ts";
import { gazeTurn, portraitAmount } from "../../../game/core/cameraZoom.ts";
import {
  pickTransition,
  postureOf,
  type Posture,
} from "../../../game/dance/transitions.ts";
import { getTimeScale } from "../../timeScale.ts";
import {
  createLoco,
  stepLoco,
  type Loco,
} from "../../../game/dance/locomotion.ts";
import { afloat, scuba } from "./afloat.ts";
import { ScubaGear } from "./ScubaGear.tsx";

import {
  acquireFace,
  acquireIris,
  irisReady,
  acquireLashes,
  IRIS_R,
  PUPIL_R,
  readMarks,
  releaseFace,
  releaseIris,
  releaseLashes,
} from "./faceCanvas.ts";
import {
  addGarmentCover,
  addLashCoverage,
  addSkinScatter,
  addTuck,
} from "./skinShading.ts";
import { takeTucks, TuckField, type Tucks } from "./tucks.ts";
import { Jewelry, readAnchors } from "./Jewelry.tsx";
import { WornJewelry } from "./WornJewelry.tsx";
import { hairAnchorKey } from "./hairPieces.ts";
import {
  JEWELRY_SLOTS,
  NO_JEWELRY,
  encodeJewelry,
  jewelryOf,
  seededJewelry,
} from "../../../game/avatar/jewelry.ts";
import { FaceMask } from "./FaceMask.tsx";
import { Glasses } from "./Glasses.tsx";
import { LashMesh, lashTint } from "./LashMesh.tsx";
import { HearingAids } from "./HearingAids.tsx";
import { isBone, isMesh, isSkinnedMesh } from "../../world/guards.ts";
import { setData } from "../../world/dataset.ts";
import { isDollReady } from "./dollReady.ts";
import { fabricMapsFor, type FabricMaps } from "./fabricTextures.ts";
import { defaultFabric } from "../../../game/avatar/fabrics.ts";
import { ClothMotion, attachClothMotion, clothProfile } from "./clothMotion.ts";
import { hairDye } from "./hairDye.ts";
import { keptNormal, type KeptNormal } from "./hairNormal.ts";
import { cloneSourceHairMaterial } from "./sourceHairDye.ts";
import { ATLAS, atlasCols, atlasRect, mergeGarments } from "./mergeGarments.ts";
import { RefCache } from "./refCache.ts";

/*
 * The 3D doll: a skinned, shape-keyed body built in Blender from MakeHuman's
 * CC0 base (art/doll/blender/), with hair and clothes as separate models on
 * the same Mixamo skeleton, loaded only when worn. She moves by Mixamo clips
 * baked onto that skeleton (anims.ts), played with one AnimationMixer:
 * crossfades between idle, walk, dance and held poses, the walk's rate
 * matched to the ground (clips.ts picks). The hand-made moves (pose.ts)
 * pose plain groups that BuiltPose carries onto the bones, faded in and out
 * over the clips.
 */

/** Where the doll's model files are served from (public/models/doll). */
const MODELS = "/models/doll";
// The "blink" morph's value at rest: the upper lid a little lowered, not
// staring (1 is a closed eye).
const REST_LID = 0.04;
// Full effect opens the remaining upper lid; cocaine is 70% as wide.
const WIDE_LID = REST_LID;
const COCAINE_STARE = 0.7;
// Fully blown pupils are this much wider than her own (about 70% of the iris).
const PUPIL_GROW = 1.2;
// Gurning grinds: the clench eases and sets again about once a second.
const GRIND_HZ = 1.1;

// the baked clips come in their own file (a big one), fetched once the first
// room shows, so they don't share the bandwidth it loads over; dolls wear
// the built poses until then
afterSceneReady(() => void loadAnims(""), 8000);
// the social and seated clip packs (gestures, sitting down) are smaller and
// wanted soon after, but not before the room is drawn: fetched a while later,
// or at once when a doll asks for a clip in one (pickClip's `need`)
afterSceneReady(() => void loadPack("", "social"), 25000);
afterSceneReady(() => void loadPack("", "seated"), 35000);
// set-off, arrival and turn clips (locomotion.ts) are small and wanted by the
// first walk
afterSceneReady(() => void loadPack("", "moves"), 20000);

// seconds to crossfade between clips, and between clips and built poses
const FADE = 0.3;

// a doll given no held pose (an NPC) strikes one of these, by seed; the
// first, none, keeps the built hip-pop pose (or the seat's own loop)
const POSE_HOLDS = [undefined, ...stillClipsOf("pose").map((c) => c.id)];
const SIT_HOLDS = [undefined, ...stillClipsOf("sit").map((c) => c.id)];
// per-frame scratch: the doll's world position for the LOD check
const worldPos = new THREE.Vector3();
// per-frame scratch for the ponytail and the drunk sway
const sway = new THREE.Euler();
const turn = new THREE.Quaternion();
// per-frame scratch for her look into a portrait's camera
const headAt = new THREE.Vector3();
const headDir = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const front = new THREE.Vector3();
const headQ = new THREE.Quaternion();
const parentQ = new THREE.Quaternion();
const gazeQ = new THREE.Quaternion();
// scratch for `readDanceClock`; shared by every doll, read at once so safe
const danceClockBuf: DanceClock = { now: 0, tempo: null };
const danceTempoBuf: Tempo = { bpm: 0, startedAt: 0 };

/** A doll's clip player: its mixer, the clip playing, and how far the
 * built pose is faded in over it (0..1). */
type Anim = {
  mixer: THREE.AnimationMixer;
  /** The action now playing, and the id of its clip ("" before the first). */
  action: THREE.AnimationAction | null;
  playing: string;
  built: number;
  /** What her body was doing last frame, and since when (clock seconds):
   * the idle slots count from it, and a change picks a joining clip. */
  posture: Posture | null;
  since: number;
  /** A one-shot joining two postures (sitting down), until it ends. */
  trans: { id: string; until: number; rate: number } | null;
  /** The play handed to the picker's caller while a transition runs. */
  transPlay: Play;
  /** What she was seen doing around walking, and the clip it set off. */
  loco: Loco;
  run: {
    id: string;
    until: number;
    rate: number;
    fade: number;
    /** Ends when she walks off (a jump in place). */
    stay?: boolean;
  } | null;
  /** The jump count last seen (WalkState.jump); -1 before the first frame,
   * so a doll that mounts after jumps began does not replay them. */
  jumped: number;
  /** The last reaction count seen (-1 before the first look). */
  reacted: number;
  /** Audio tempo last synced to a playing dance clip (0/-1 when unset). */
  beatBpm: number;
  beatStart: number;
};
/** The 13 old pose groups (see `pose.ts`), for the proxy rig `BuiltPose` reads. */
const JOINTS = [
  "body",
  "head",
  "lArm",
  "lFore",
  "rArm",
  "rFore",
  "lLeg",
  "lShin",
  "rLeg",
  "rShin",
  "lFoot",
  "rFoot",
  "pony",
] as const;

/** How fast the doll is moving over the ground, m/s: the legs keep pace.
 * `yaw` (facing, radians) lets her turn on the spot, and `hurry` (the jog,
 * not a stroll) picks her set-off; both optional (locomotion.ts). */
export type WalkState = {
  speed: number;
  yaw?: number;
  hurry?: boolean;
  /** Counts jumps: each new count plays the jump clip. */
  jump?: number;
  /** Which baked jump clip to play for the latest jump (default "jump"). */
  jumpClip?: "jump" | "jump-run" | "jump-sprint";
  /** True when a standing jump should cancel if she walks off (default true). */
  jumpStay?: boolean;
  /** A reaction (a flinch, a trip): each new `n` plays the baked clip `id`
   * once, where she stands (game/social/reactions.ts). */
  react?: { id: string; n: number };
};

// The committed art settings (`../appearance.json`), parsed once; a bad file falls back to no edits.
const SAVED_APPEARANCE = parseAppearance(savedAppearance) ?? EMPTY_APPEARANCE;

/** Props of `HumanDoll` (also the rest of `DollProps` in `../Doll.tsx`, plus extra group props). */
type Props = {
  /** Lab overrides replace the committed art settings for this preview. */
  appearance?: AppearanceSettings;
  /** Called with the editable parts whenever they change (the Character Lab's list); its presence also turns on the lab's edit mode. */
  onAppearanceParts?: ((parts: AppearancePart[]) => void) | undefined;
  /** Closet body sliders, 0 to 100 each. */
  body?: BodyShape | undefined;
  /** Whether a wearable medical face mask is on (cold protection, #1363). */
  masked?: boolean | undefined;
  look: Look;
  swim?: SwimLook | null | undefined;
  mood: Mood;
  dance?: DanceMoveId | undefined;
  couple?: CoupleRole | undefined;
  /** Kissing: the partner's face height, met by bending or rising (reach.ts). */
  partnerFace?: number | undefined;
  /** A held motion-capture pose (STILL_CLIPS id) for the pose and sit moods. */
  hold?: string | undefined;
  boxing?: boolean | undefined;
  buzzed?: boolean | undefined;
  /** A peer's felt substance, from their move action (the player's own
   * doll reads the live meters instead). */
  under?: Substance | undefined;
  walk?: { current: WalkState } | undefined;
  seed?: number | undefined;
  /** The player's own doll, with the local controls and full-rate animation. */
  own?: boolean | undefined;
  /** Expose asset and paint readiness to the character lab. */
  capture?: boolean | undefined;
  /** False where sitting down or standing up must not play a clip (a ride
   * that carries her seated). */
  joins?: boolean | undefined;
  /** Only calm idles (breathing, a weight shift): no fidgets, for a preview
   * that must hold still, like the dressing room. */
  still?: boolean | undefined;
  /** Holds the doll in the pose it has: no clip, sway or fade advances. */
  frozen?: boolean | undefined;
  /** No garments, shoes or tucks: the bare body (the character lab's check of
   * the body and of how it sits under clothes). Hair and jewelry stay. */
  bare?: boolean | undefined;
} & Omit<ThreeElements["group"], "children">;

/** The part files a look wears, by kind: `hair` (a URL or null), `garments`
 * (each with its slot `key`, URL, dye, fabric, cover-mask name and finish),
 * `shoes` (URL or null) and `tucks` (every cover-mask name the worn things
 * carry). `swim` replaces the outfit; `bare` strips garments and shoes. */
// salon styles wear the closest 3D hair until they get models of their own
export function partsFor(look: Look, swim: SwimLook | null, bare = false) {
  // a man wears the parts fitted to the man's body
  const m = modelSuffix(look);
  const wear = wearOf(look);
  // one model per worn garment (wardrobe.ts), each tracked under its slot;
  // in swimwear rooms the swimsuit alone
  const garments =
    swim && !bare
      ? swimAssets(swim.style, bodyOf(look)).map(({ key, model, tuck }) => ({
          key,
          url: `${MODELS}/${model}${m}.glb`,
          color: swim.color,
          fabric: undefined,
          tuck,
          finish: "cloth" as const,
        }))
      : SLOTS.flatMap((slot) => {
          const worn =
            wear[slot] ?? (slot === "bottom" ? liningOf(wear) : undefined);
          if (!worn || bare) return [];
          const { model, tuck } = garmentAsset(slot, worn.id);
          const finish: "cloth" | "sheer" | "fishnet" =
            worn.id === "fishnet-tights"
              ? "fishnet"
              : worn.id === "sheer-tights"
                ? "sheer"
                : "cloth";
          return [
            {
              key: slot,
              url: `${MODELS}/${model}${m}.glb`,
              color: worn.color,
              fabric: worn.fabric,
              tuck,
              finish,
            },
          ];
        });
  return {
    // Hats replace the hair mesh to keep it inside the crown.
    hair:
      look.hairStyle === "bald" || (!swim && !bare && wear.hat)
        ? null
        : `${MODELS}/hair-${hairModelOf(look.hairStyle)}${m}.glb`,
    garments,
    shoes: swim || bare ? null : `${MODELS}/shoes-${shoesOf(look)}${m}.glb`,
    tucks: [
      ...garments.flatMap((g) => (g.tuck ? [g.tuck] : [])),
      ...(swim || bare ? [] : [`tuck_${shoesOf(look)}`]),
    ],
  };
}

/** Every mesh under `root` that has morph targets (the ones the shape keys must reach). */
const morphMeshes = (root: THREE.Object3D) => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (isMesh(o) && o.morphTargetDictionary) out.push(o);
  });
  return out;
};

/** Gives a skinned mesh's geometry `aShin`: per vertex, the weight on the
 * left and on the right shin bone, for hiding the skin over a prosthesis. */
function addShinWeights(mesh: THREE.SkinnedMesh) {
  const g = mesh.geometry;
  if (g.getAttribute("aShin")) return;
  const index = g.getAttribute("skinIndex");
  const weight = g.getAttribute("skinWeight");
  if (!index || !weight) return;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const sides = [HIDDEN_BONES.legL, HIDDEN_BONES.legR].map(
    (list) => new Set(list.map((n) => names.indexOf(n)).filter((i) => i >= 0)),
  );
  const out = new Float32Array(index.count * 2);
  for (let i = 0; i < index.count; i++)
    for (const [k, bones] of sides.entries())
      for (let c = 0; c < 4; c++)
        if (bones.has(index.getComponent(i, c)))
          out[i * 2 + k] += weight.getComponent(i, c);
  g.setAttribute("aShin", new THREE.BufferAttribute(out, 2));
}

/** The big wheels' radius, meters (art/doll/blender/wheelchair.py). */
const WHEEL_RADIUS = 0.32;

/** The wheelchair a seated gait rolls in (art/doll/blender/wheelchair.py,
 * CC-BY by Loic): feet on the floor, the seat under the doll's hips; its rear
 * wheels turn with the ground speed. */
function Wheelchair({ walk }: { walk?: { current: WalkState } | undefined }) {
  const { scene } = useGLTF(`${MODELS}/wheelchair.glb`);
  const chair = useMemo(() => scene.clone(true), [scene]);
  const wheels = useMemo(
    () =>
      ["wheelL", "wheelR"].flatMap((name) => {
        const wheel = chair.getObjectByName(name);
        return wheel ? [wheel] : [];
      }),
    [chair],
  );
  useFrame((_, dt) => {
    const turn = ((walk?.current.speed ?? 0) * dt) / WHEEL_RADIUS;
    for (const wheel of wheels) wheel.rotation.x += turn;
  });
  return <primitive object={chair} />;
}

/** Sets the named morph target to `value` on every mesh that has it. */
function setMorph(meshes: THREE.Mesh[], name: string, value: number) {
  for (const m of meshes) {
    const i = m.morphTargetDictionary?.[name];
    if (i !== undefined && m.morphTargetInfluences)
      m.morphTargetInfluences[i] = value;
  }
}

/** The iris painted before the look's own eye color is applied. */
const DEFAULT_EYE = "#6b3f22";

/** Shared source data follows glTF UVs and is never interpreted as color. */
/** Texture setup for the skin's relief and shine map: data, not color, glTF-oriented, filtered. */
function prepareSkinSurface(surface: THREE.Texture) {
  surface.colorSpace = THREE.NoColorSpace;
  surface.flipY = false;
  surface.anisotropy = 4;
  surface.needsUpdate = true;
}

/**
 * The doll's body, built once per body model and shared state: a clone of the
 * skinned scene with this doll's own skin, eye, lash and cornea materials, the
 * far low-poly body, the cover-mask texture, the bone map and rest inverses,
 * the built-pose driver and hand grips. Then effects keep it in step with the
 * look: the painted face (acquired from the shared cache), the irises, iris
 * size, limbal ring and lashes. `eyeColor*`, `irisSize`, `limbalRing` and
 * `irisPattern` come from the look's face. Everything it owns is disposed when
 * the body changes or the doll unmounts.
 */
function useBody(
  look: Look,
  eyeColor: Face["eyeColor"],
  eyeColorRight: Face["eyeColorRight"],
  irisSize: number,
  limbalRing: number,
  irisPattern: Face["irisPattern"],
) {
  // women and men are separate dolls, each with its own skeleton
  const m = modelSuffix(look);
  const gltf = useGLTF(`${MODELS}/body${m}.glb`);
  const loGltf = useGLTF(`${MODELS}/body${m}-lo.glb`);
  const surface = useTexture(
    `/models/doll/textures/doll-skin-surface${m}.png`,
    prepareSkinSurface,
  );
  const invalidate = useThree((s) => s.invalidate);
  const body = useMemo(() => {
    // the garment tucks leave the bodies' morph targets (once per cached
    // geometry, before cloning) for this doll's tuck texture (tucks.ts)
    const tucksOf = (
      root: THREE.Object3D,
      isBody: (o: THREE.Mesh) => boolean,
    ) => {
      const found: { tucks: Tucks; count: number }[] = [];
      root.traverse((o) => {
        if (!isMesh(o)) return;
        const tucks = takeTucks(o);
        if (isBody(o))
          found.push({
            tucks,
            count: o.geometry.attributes.position?.count ?? 0,
          });
      });
      return found[0] ?? null;
    };
    const nearTucks = tucksOf(
      gltf.scene,
      (o) => o.material instanceof THREE.Material && o.material.name === "skin",
    );
    const farTucks = tucksOf(loGltf.scene, isSkinnedMesh);
    const tuck = new TuckField(
      nearTucks?.tucks ?? new Map(),
      nearTucks?.count ?? 0,
      farTucks?.tucks ?? null,
      farTucks?.count ?? 0,
    );
    // the texel the shown body starts at: the near body's, or the far LOD's
    const tuckBase: THREE.IUniform<number> = { value: 0 };
    const scene = cloneSkinned(gltf.scene);
    const bones = new Map<string, THREE.Bone>();
    scene.traverse((o) => {
      if (isBone(o)) bones.set(o.name, o);
    });
    // the built-pose driver reads the bones' rest, so it is made first
    const built = new BuiltPose(bones, scene);
    const pony = bones.get(BONE.pony) ?? null;
    const head = bones.get(BONE.head) ?? null;
    // model space to each bone's rest frame, for jewelry hung on bones;
    // the fresh clone is unparented, so its world space is model space
    scene.updateMatrixWorld(true);
    const restInverse = new Map<string, THREE.Matrix4>();
    for (const [name, bone] of bones)
      restInverse.set(name, bone.matrixWorld.clone().invert());
    // the fingers' bend round a carried bag, read from the same rest pose
    const grip = new HandGrip(bones);
    const leftGrip = new HandGrip(bones, "Left");
    // where her head points, in the head bone's own frame: at rest she
    // faces +z (each skeleton's bones rest on different axes)
    const headFront = new THREE.Vector3(0, 0, 1);
    if (head)
      headFront.applyQuaternion(
        head.getWorldQuaternion(new THREE.Quaternion()).invert(),
      );
    let meta: unknown = null;
    scene.traverse((o) => {
      if (typeof o.userData.doll === "string") meta = o.userData.doll;
    });
    // Fine skin relief and varied shine keep the face responsive to lighting.
    // R carries source-derived height and G carries roughness. The maps are
    // shared per body, independently of complexion and removable makeup.
    const skin = new THREE.MeshStandardMaterial({
      roughness: 0.85,
      roughnessMap: surface,
      bumpMap: surface,
      bumpScale: 0.00035,
      emissive: "#ffffff",
      emissiveIntensity: 0.035,
    });
    // a prosthetic leg hides the skin skinned to its shin (Prosthetics.tsx):
    // each vertex carries its left and right shin weights as `aShin`
    const shinHide: THREE.IUniform<THREE.Vector2> = {
      value: new THREE.Vector2(),
    };
    skin.onBeforeCompile = (shader) => {
      shader.uniforms.uHideShin = shinHide;
      shader.uniforms.uTuck = { value: tuck.texture };
      shader.uniforms.uTuckBase = tuckBase;
      shader.vertexShader = addTuck(shader.vertexShader).replace(
        "void main() {",
        "attribute vec2 aShin;\nvarying vec2 vShin;\nvoid main() {\nvShin = aShin;",
      );
      shader.fragmentShader = addSkinScatter(
        addGarmentCover(shader.fragmentShader).replace(
          "void main() {",
          "varying vec2 vShin;\nuniform vec2 uHideShin;\nvoid main() {\nif (dot(vShin, uHideShin) > 0.25) discard;",
        ),
      );
    };
    skin.customProgramCacheKey = () => "doll-skin-shin-scatter-tuck";
    // shadow maps draw with depth (and point-light distance) materials, which
    // don't share the skin's patch: give them the tuck too, or untucked skin
    // poking past the cloth would shade the clothes over it
    const tucked = <M extends THREE.Material>(material: M, key: string): M => {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uTuck = { value: tuck.texture };
        shader.uniforms.uTuckBase = tuckBase;
        shader.vertexShader = addTuck(shader.vertexShader);
        shader.fragmentShader = addGarmentCover(shader.fragmentShader);
      };
      material.customProgramCacheKey = () => key;
      return material;
    };
    const skinDepth = tucked(
      new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
      "doll-skin-depth-tuck",
    );
    const skinDistance = tucked(
      new THREE.MeshDistanceMaterial(),
      "doll-skin-distance-tuck",
    );
    const lashes = new THREE.MeshStandardMaterial({
      color: "#0d0609",
      // until the lash-style effect runs; natural stays cached
      map: acquireLashes("natural"),
      alphaTest: 0.4,
      // under MSAA each strand's edge resolves to partial coverage instead
      // of a stair-stepped cutout (three sharpens alpha around alphaTest)
      alphaToCoverage: true,
      side: THREE.DoubleSide,
    });
    lashes.onBeforeCompile = (shader) => {
      shader.fragmentShader = addLashCoverage(shader.fragmentShader);
    };
    lashes.customProgramCacheKey = () => "doll-lashes";
    const eye = new THREE.MeshStandardMaterial({
      // until the eye-color effect runs; the default stays cached
      map: acquireIris(DEFAULT_EYE),
      roughness: 0.3,
    });
    // pupil size (0 her own, 1 blown): the dark disc grows and the iris's
    // fibers squeeze into the ring left, as a real iris does, so the one
    // painted texture serves every size
    const pupil: THREE.IUniform<number> = { value: 0 };
    // weed reddens the whites: a uniform on this doll's own eye material
    // (no texture repaint, no extra draw call) blends near-white texels
    // (the sclera, #f4ece8) toward a bloodshot red
    const redness: THREE.IUniform<number> = { value: 0 };
    // heterochromia: both eyeballs are one mesh, so the right eye (model
    // x < 0, the side the vertex attribute keeps before skinning) samples its
    // own iris texture when one is set
    const irisRight: THREE.IUniform<THREE.Texture | null> = { value: null };
    const twoIrises: THREE.IUniform<boolean> = { value: false };
    // the face's iris size (1 = the painted radius) and limbal ring strength
    // (0 none, 1 a heavy dark rim): both in the shader, so every iris
    // texture and the pupil mapping share them (#1689)
    const irisScale: THREE.IUniform<number> = { value: 1 };
    const limbal: THREE.IUniform<number> = { value: 0 };
    eye.onBeforeCompile = (shader) => {
      shader.uniforms.uPupil = pupil;
      shader.uniforms.uRed = redness;
      shader.uniforms.uIrisRight = irisRight;
      shader.uniforms.uTwoIrises = twoIrises;
      shader.uniforms.uIrisScale = irisScale;
      shader.uniforms.uLimbal = limbal;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying float vEyeSide;",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvEyeSide = position.x;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "void main() {",
          "uniform float uPupil;\nuniform float uRed;\nuniform sampler2D uIrisRight;\nuniform bool uTwoIrises;\nuniform float uIrisScale;\nuniform float uLimbal;\nvarying float vEyeSide;\nvoid main() {",
        )
        .replace(
          "#include <map_fragment>",
          [
            "#ifdef USE_MAP",
            "vec2 pupilD = vMapUv - 0.5;",
            "float eyeR = length(pupilD);",
            // the iris size scales where the painted iris lands on the ball:
            // radii below are measured in the texture's own iris scale
            "float pupilR = eyeR / uIrisScale;",
            `float pupilTo = ${PUPIL_R.toFixed(4)} * (1.0 + uPupil * ${PUPIL_GROW.toFixed(2)});`,
            "float pupilFrom = pupilR < pupilTo",
            `  ? pupilR * ${PUPIL_R.toFixed(4)} / pupilTo`,
            `  : mix(${PUPIL_R.toFixed(4)}, ${IRIS_R.toFixed(4)}, clamp((pupilR - pupilTo) / (${IRIS_R.toFixed(4)} - pupilTo), 0.0, 1.0));`,
            // the sclera and the back of the ball keep their own texels: past
            // the (scaled) iris edge, sampling is at the larger of the real
            // radius and the iris edge, capped just past the painted iris
            // edge (white there), so a shrunken iris never reads texels
            // beyond the texture's own sclera or outside [0, 1]
            `if (pupilR >= ${IRIS_R.toFixed(4)}) pupilFrom = max(eyeR, min(pupilR, ${(IRIS_R * 1.08).toFixed(4)}));`,
            "vec2 irisUv = 0.5 + pupilD * (pupilFrom / max(eyeR, 1e-5));",
            "diffuseColor *= (uTwoIrises && vEyeSide < 0.0) ? texture2D(uIrisRight, irisUv) : texture2D(map, irisUv);",
            // the limbal ring: the outer band of the iris darkens toward the
            // white, fading back out just past the edge
            `float rim = smoothstep(${(IRIS_R * 0.68).toFixed(4)}, ${(IRIS_R * 0.94).toFixed(4)}, pupilR) * (1.0 - smoothstep(${(IRIS_R * 0.99).toFixed(4)}, ${(IRIS_R * 1.05).toFixed(4)}, pupilR));`,
            "diffuseColor.rgb *= 1.0 - rim * uLimbal;",
            "#endif",
            "float whites = smoothstep(0.8, 0.92, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));",
            "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.22, 0.2), uRed * whites);",
          ].join("\n"),
        );
    };
    eye.customProgramCacheKey = () => "doll-eye";
    // the clear cornea only adds its reflection: black (no diffuse) and
    // additive, so catchlights land at full strength (a 0.12 opacity also
    // scaled the specular to an eighth, leaving the eyes dull)
    const cornea = new THREE.MeshStandardMaterial({
      color: "#000000",
      roughness: 0.06,
      metalness: 0,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    // Full eyeballs and corneas are used near; a single low-poly eye draw
    // fills both sockets when the distance body is shown.
    const eyeballs: THREE.Mesh[] = [];
    scene.traverse((o) => {
      if (!isMesh(o)) return;
      o.frustumCulled = false;
      const name = o.material instanceof THREE.Material ? o.material.name : "";
      if (name === "eye" || name === "cornea") eyeballs.push(o);
      o.material =
        name === "lashes"
          ? lashes
          : name === "eye"
            ? eye
            : name === "cornea"
              ? cornea
              : skin;
      if (o.material === skin) {
        o.customDepthMaterial = skinDepth;
        o.customDistanceMaterial = skinDistance;
      }
    });
    const sourceEye = eyeballs.find((mesh) => mesh.material === eye);
    let farEyes: THREE.SkinnedMesh | null = null;
    if (sourceEye && isSkinnedMesh(sourceEye)) {
      const geometry = farEyeGeometry(sourceEye.geometry);
      if (geometry) {
        // Clone the source eye's skin binding and transform: the proxy
        // operates in exactly that quantized local frame and uses its iris.
        farEyes = sourceEye.clone();
        farEyes.name = "FarEyes";
        farEyes.geometry = geometry;
        // The cloned mesh keeps the glTF morph dictionary and influences;
        // the generated target order matches the source.
        farEyes.visible = false;
        sourceEye.parent?.add(farEyes);
      }
    }
    // the far LOD body: MakeHuman's 1.6k-vertex proxy on the same bones,
    // shown instead of the full skin (and lashes) when the camera is far
    const near: THREE.Mesh[] = [];
    scene.traverse((o) => {
      if (isSkinnedMesh(o) && (o.material === skin || o.material === lashes))
        near.push(o);
    });
    const lods: THREE.SkinnedMesh[] = [];
    loGltf.scene.traverse((o) => {
      if (!isSkinnedMesh(o) || lods.length) return;
      const mesh = o.clone();
      mesh.bind(
        new THREE.Skeleton(
          o.skeleton.bones.map((b) => bones.get(b.name) ?? b),
          o.skeleton.boneInverses,
        ),
        o.bindMatrix,
      );
      mesh.morphTargetInfluences?.fill(0);
      mesh.material = skin;
      mesh.customDepthMaterial = skinDepth;
      mesh.customDistanceMaterial = skinDistance;
      mesh.frustumCulled = false;
      mesh.visible = false;
      addShinWeights(mesh);
      lods.push(mesh);
      scene.add(mesh);
    });
    for (const mesh of near) if (isSkinnedMesh(mesh)) addShinWeights(mesh);
    return {
      scene,
      near,
      eyeballs,
      farEyes,
      shinHide,
      tuck,
      tuckBase,
      skinShadows: [skinDepth, skinDistance],
      far: lods[0] ?? null,
      bones,
      /** Names this skeleton for clipsFor: one per body file. */
      key: m,
      built,
      hips: bones.get(BONE.hips) ?? null,
      pony,
      ponyRest: pony?.quaternion.clone() ?? new THREE.Quaternion(),
      head,
      headFront,
      grip,
      leftGrip,
      marks: readMarks(meta),
      anchors: readAnchors(meta),
      restInverse,
      skin,
      lashes,
      eye,
      pupil,
      redness,
      irisRight,
      twoIrises,
      irisScale,
      limbal,
      materials: [skin, lashes, eye, cornea],
    };
  }, [gltf, loGltf, m, surface]);

  useEffect(
    () => () => {
      // the textures belong to the face, iris and lash caches (faceCanvas.ts);
      // give back the natural lashes the material started with
      releaseLashes("natural");
      for (const m of body.materials) m.dispose();
      body.skinShadows.forEach((m) => m.dispose());
      body.farEyes?.geometry.dispose();
      body.tuck.dispose();
    },
    [body],
  );

  // the parts of the look painted into the face texture
  const {
    skin: skinTone,
    lips,
    brows,
    shadow,
    makeup,
    beard,
    hairColor,
    body: build,
    face: faceCode,
    browColor,
    browTune,
  } = look;
  // the man's clip file loads only once a man is in the scene
  useEffect(() => {
    if (!body.key) return;
    afterSceneReady(() => void loadAnims(body.key), 8000);
    afterSceneReady(() => void loadPack(body.key, "social"), 25000);
    afterSceneReady(() => void loadPack(body.key, "seated"), 35000);
    afterSceneReady(() => void loadPack(body.key, "moves"), 20000);
  }, [body.key]);
  useEffect(() => {
    const { marks, skin } = body;
    // plain skin until the painted face arrives, then the texture tints both
    skin.color.set(skinTone);
    skin.emissive.set(skinTone);
    if (!marks) return;
    let live = true;
    // dolls with the same look share one painted face, kept a while after
    // the last lets go (faceCanvas.ts)
    const face = acquireFace(
      {
        skin: skinTone,
        lips,
        brows,
        shadow,
        makeup,
        beard,
        hairColor,
        body: build,
        face: faceCode,
        browColor,
        browTune,
      },
      marks,
      body.key,
    );
    face.texture
      .then((t) => {
        if (!live) return;
        skin.color.set("#ffffff");
        // a warm red glow through the skin's own colors: light scattering
        // under real skin, not a flat white sheen
        skin.emissive.set("#ffb39c");
        skin.map = t;
        skin.emissiveMap = t;
        skin.needsUpdate = true;
        invalidate();
      })
      // a missing mask leaves plain skin rather than breaking the room
      .catch((e: unknown) => console.warn(e));
    return () => {
      live = false;
      releaseFace(face.key);
    };
  }, [
    body,
    skinTone,
    lips,
    brows,
    shadow,
    makeup,
    beard,
    hairColor,
    build,
    faceCode,
    browColor,
    browTune,
    invalidate,
  ]);
  useEffect(() => {
    const map = acquireIris(eyeColor, irisPattern);
    body.eye.map = map;
    body.eye.needsUpdate = true;
    invalidate();
    // a textured iris redraws once its image has loaded
    void irisReady(map).then(() => invalidate());
    return () => releaseIris(eyeColor, irisPattern);
  }, [body, eyeColor, irisPattern, invalidate]);
  useEffect(() => {
    // the right eye's own iris, when it differs
    body.twoIrises.value = eyeColorRight !== undefined;
    const right = eyeColorRight
      ? acquireIris(eyeColorRight, irisPattern)
      : null;
    body.irisRight.value = right;
    invalidate();
    if (right) void irisReady(right).then(() => invalidate());
    return () => {
      if (eyeColorRight) releaseIris(eyeColorRight, irisPattern);
    };
  }, [body, eyeColorRight, irisPattern, invalidate]);
  useEffect(() => {
    // iris size: ±15% of the painted radius; limbal ring: none at -1, a
    // subtle rim at 0 (most eyes have one), heavy at 1
    body.irisScale.value = 1 + 0.15 * irisSize;
    // continuous over the whole slider: -1 → 0 (painted edge only), 0 → 0.2
    // (the subtle default), 1 → 0.9 (heavy)
    body.limbal.value =
      limbalRing < 0 ? 0.2 * (1 + limbalRing) : 0.2 + 0.7 * limbalRing;
    invalidate();
  }, [body, irisSize, limbalRing, invalidate]);
  const { lashes: lashStyle, lashColor } = makeupOf({ makeup });
  useEffect(() => {
    // a mesh look (LashMesh) replaces the painted card: hide it, keep the
    // natural texture so switching back needs no repaint
    const mesh = isMeshLash(lashStyle);
    body.lashes.visible = !mesh;
    const card = mesh ? "natural" : lashStyle;
    body.lashes.map = acquireLashes(card);
    body.lashes.color.set(lashTint(lashColor));
    body.lashes.needsUpdate = true;
    invalidate();
    return () => releaseLashes(card);
  }, [body, lashStyle, lashColor, invalidate]);
  return body;
}

/**
 * Real hair's look is its shine: two highlight bands running across the
 * strands (Kajiya-Kay), a bright white one and a broader one tinted with the
 * hair's own color, each broken up strand by strand. Adds them to a standard
 * material; needs the card geometry's `hairTangent` (across the lock).
 */
function hairShine<M extends THREE.MeshStandardMaterial>(material: M): M {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute vec4 hairTangent;\nvarying vec3 vHairDir;\nvoid main() {",
      )
      .replace(
        "#include <defaultnormal_vertex>",
        [
          "#include <defaultnormal_vertex>",
          "vec3 hairT = hairTangent.xyz;",
          "#ifdef USE_SKINNING",
          "hairT = (skinMatrix * vec4(hairT, 0.0)).xyz;",
          "#endif",
          // along the strand, root to tip
          "vHairDir = normalize(normalMatrix * (cross(objectNormal, hairT) * hairTangent.w));",
        ].join("\n"),
      );
    shader.fragmentShader = shader.fragmentShader
      // the cards are thin and seen at every angle, so Schlick's grazing
      // reflectance (1.0) would ring every lock's edge and tip in white
      // sky; a cuticle scatters, it does not mirror
      // and a flat card lit at the highlight angle would shine as one plastic
      // sheet: the base highlight is kept to the texture's fibers too
      .replace(
        "#include <lights_physical_fragment>",
        [
          "#ifdef USE_MAP",
          "float hairFiber = smoothstep(0.45, 0.95, texture2D(map, vMapUv).g);",
          "#else",
          "float hairFiber = 0.5;",
          "#endif",
          THREE.ShaderChunk.lights_physical_fragment
            .replaceAll(
              "material.specularF90 = 1.0;",
              "material.specularF90 = 0.2;",
            )
            .replace(
              "material.specularColor = vec3( 0.04 );",
              "material.specularColor = vec3( 0.005 + 0.025 * hairFiber );",
            ),
        ].join("\n"),
      )
      .replace(
        "void main() {",
        [
          "varying vec3 vHairDir;",
          "float hairLobe(vec3 T, vec3 H, float e) {",
          "  float d = dot(T, H);",
          "  return pow(sqrt(max(0.0, 1.0 - d * d)), e);",
          "}",
          "void main() {",
        ].join("\n"),
      )
      .replace(
        "#include <lights_fragment_end>",
        [
          "#include <lights_fragment_end>",
          "#if NUM_DIR_LIGHTS > 0",
          "{",
          "  vec3 V = normalize(vViewPosition);",
          "  vec3 T = normalize(vHairDir);",
          // the strand texture's own fibers (pale hairs, darker gaps) break
          // the bands up hair by hair and set each one's highlight a little
          // higher or lower; its mips blend them into a soft sheen far off.
          // (A hash per texture column did this in blocks a few texels
          // wide: smeared gray bars across a close-up.)
          "  #ifdef USE_MAP",
          "  float fiber = smoothstep(0.45, 0.95, texture2D(map, vMapUv).g);",
          "  #else",
          "  float fiber = 0.5;",
          "  #endif",
          "  float shift = (fiber - 0.5) * 0.35;",
          // straight locks sit near the highlight angle all along, so the
          // white lobe is kept faint and only on the fibers
          "  float glint = fiber;",
          // the white lobe is a sparkle against dark hair: dimmer on it
          "  float dim = 0.45 + 0.55 * clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) * 4.0, 0.0, 1.0);",
          // light scatters through the loose hairs at the silhouette: a rim
          // of the hair's own color, which is what keeps dark hair from
          // reading as a solid cap
          "  float rim = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 3.0);",
          "  reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * 0.25 * (0.5 + 0.5 * fiber);",
          "  vec3 T1 = normalize(T + normal * (0.08 + shift));",
          "  vec3 T2 = normalize(T + normal * (-0.12 + shift));",
          "  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {",
          "    vec3 L = directionalLights[i].direction;",
          "    vec3 H = normalize(L + V);",
          "    float lit = smoothstep(-0.25, 0.5, dot(normal, L));",
          "    float a = hairLobe(T1, H, 36.0) * 0.03 * glint * dim;",
          "    float b = hairLobe(T2, H, 22.0) * 0.2 * (0.15 + 0.85 * fiber);",
          "    reflectedLight.directSpecular += directionalLights[i].color * lit *",
          "      (vec3(a) + b * diffuseColor.rgb * 1.6);",
          "  }",
          "}",
          "#endif",
        ].join("\n"),
      );
  };
  material.customProgramCacheKey = () => "hair-shine";
  return material;
}

/** Hair: strand cards shine with two highlight bands (hairShine); untextured
 * sculpted hair (afro, braids, buns) has no strand direction, so it stays
 * matte with a soft sheen. Baked root-to-tip shading tints both. */
function hairMaterial(
  color: string,
  map: THREE.Texture | null,
  shaded: boolean,
  rich: boolean,
  /** Cut out by its alpha: strand cards are; a textured scalp cap is not. */
  cutout: boolean,
  /** Strand cards shine; a pack style's scalp cap (`*_cap`) stays matte. */
  shine: boolean,
  /** A source's own normal map, kept by refit_hair.py's `textures`. */
  normal: KeptNormal,
) {
  // hair over the back is seen edge-on: without anisotropic filtering the
  // blurred mip's alpha breaks into specks at the cut-out threshold
  if (map) map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({
    map,
    ...normal,
    color: hairDye(color),
    vertexColors: shaded,
    // the shine comes from the bands; the base lighting stays soft (the
    // noon sun is 8: at 0.5 its own highlight silvered dark hair)
    roughness: map ? 0.72 : 0.6,
    side: THREE.DoubleSide,
    alphaTest: map && cutout ? (rich ? 0.3 : 0.4) : 0,
    // Strand cards are a few texels wide, so their mips lose alpha unevenly
    // and a hard cut-out flickers into white specks against dark hair.
    // Alpha-to-coverage turns the (sharpened) alpha into MSAA coverage:
    // soft, stable edges, no sorting and no second blended pass.
    alphaToCoverage: Boolean(map && cutout),
  });
  // the shine bands run along strand cards; on the broad, smooth scalp cap
  // they would read as white streaks, so the cap stays matte
  return map && cutout && shine ? hairShine(material) : material;
}

type Tint = {
  color: string;
  kind: "hair" | "cloth" | "gloss" | "keep" | "sheer" | "fishnet";
  alphaMap?: THREE.Texture | undefined;
  /** A cloth's fabric id; none uses the authored detail and default weave. */
  fabric?: string | undefined;
  /** A source hairstyle bow can use a color separate from its hair. */
  tieColor?: string | undefined;
};

/** How a cloth catches light, by the Blender material it was cut from: its
 * name up to any "_<garment>" (garments.py names them "satin_kimono"). */
const FEEL: Record<string, { roughness: number; metalness?: number }> = {
  satin: { roughness: 0.32 },
  // the silk scarves (accessories.py; its belts are leather, its knits knit)
  silk: { roughness: 0.3 },
  // the carried bags' weaves and canvas (carried.py)
  straw: { roughness: 0.85 },
  canvas: { roughness: 0.9 },
  sequin: { roughness: 0.25, metalness: 0.8 },
  velour: { roughness: 0.95 },
  fur: { roughness: 0.95 },
  knit: { roughness: 0.95 },
  leather: { roughness: 0.42 },
};
/** The fabric's cloth in place of the garment's own weave. */
const fabricLook = (maps: FabricMaps, rich: boolean) => ({
  map: maps.map,
  ...maps.feel,
  ...(rich ? fabricRelief(maps) : undefined),
});

/** The expensive weave and packed surface samples are for high detail. */
const fabricRelief = (maps: FabricMaps) => ({
  normalMap: maps.normalMap,
  roughnessMap: maps.surfaceMap,
  metalnessMap: maps.surfaceMap,
});

/**
 * Keeps the garment's own grey detail map (seams, folds) as a light multiply
 * over its fabric: the map rides the ambient-occlusion slot, which has its
 * own UV transform and is otherwise unused, and the shader reads it here.
 */
function keepDetail(
  mat: THREE.MeshStandardMaterial,
  detail: THREE.Texture | null,
) {
  if (!detail) return;
  mat.aoMap = detail;
  mat.aoMapIntensity = 0;
  mat.customProgramCacheKey = () => "fabric-detail";
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `#include <map_fragment>
      diffuseColor.rgb *= mix(0.55, 1.0, texture2D(aoMap, vAoMapUv).r);`,
    );
  };
}

const feelOf = (material: string | undefined) =>
  FEEL[(material ?? "").split("_")[0] ?? ""];

/** Metal parts of a dyed garment (accessories.py's buckles and chains),
 * by material name: they keep their own finish. */
const HARDWARE: Record<
  string,
  { color: string; metalness: number; roughness: number }
> = {
  "hardware-gold": { color: "#c9a24a", metalness: 1, roughness: 0.25 },
  "hardware-silver": { color: "#c4c8ce", metalness: 1, roughness: 0.22 },
};

/** A part's low-poly twin, worn while the doll is far off (optimize-doll.sh
 * simplifies every hair, outfit and shoe file into one). */
const lodOf = (url: string) => url.replace(/\.glb$/, "-lo.glb");

type Built = ReturnType<typeof buildPart>;

/**
 * A worn part, re-bound to the body's bones and tinted. Its low-poly twin
 * loads first and is worn far off; the full model downloads only once the
 * doll first comes within LOD range, so a street of distant dolls never
 * fetches their full hair and clothes. Until it arrives the twin stays on.
 * The player's own doll (`full`) skips the twin: it is always close, and
 * fetching both doubled its first download.
 */
function Part({
  url,
  bones,
  tint,
  far,
  onMeshes,
  full = false,
  motion,
}: {
  url: string;
  bones: Map<string, THREE.Bone>;
  tint: Tint;
  /** Set while the doll wears its far LOD. */
  far: { current: boolean };
  /** The part's meshes, and how far its soles lift the doll (meters). */
  onMeshes: (meshes: THREE.Mesh[] | null, lift: number) => void;
  /** Wear the full model from the start, with no twin. */
  full?: boolean;
  /** Per-doll spring uniforms for full-detail worn parts. */
  motion?: ClothMotion | undefined;
}) {
  const detail = useDetail();
  const rich = detail !== "low";
  // low detail wears hair with 1024 px maps; high keeps the authored ones
  const nearUrl = hairTextureUrl(highDetailUrl(url, detail === "high"), detail);
  const gltfLo = useGLTF(full ? nearUrl : lodOf(url));
  const { shadows } = useGraphics();
  const { color, kind, alphaMap, fabric, tieColor } = tint;
  const lo = useMemo(
    () =>
      buildPart(
        gltfLo.scene,
        bones,
        { color, kind, alphaMap, fabric, tieColor },
        full && rich,
        full ? motion : undefined,
        url,
      ),
    [
      gltfLo,
      bones,
      color,
      kind,
      alphaMap,
      fabric,
      tieColor,
      full,
      rich,
      motion,
      url,
    ],
  );
  // the full model, once it has been wanted and has loaded
  const [wantNear, setWantNear] = useState(false);
  const [near, setNear] = useState<Built | null>(null);
  useFrame(() => {
    if (full) return;
    if (!wantNear && !far.current) setWantNear(true);
    const showLo = far.current || !near;
    // the lineup's screenshots wait while a near doll still wears its twin
    lo.group.userData.nearPending = !far.current && !near;
    if (lo.group.visible !== showLo) lo.group.visible = showLo;
    if (near && near.group.visible === showLo) near.group.visible = !showLo;
  });
  useEffect(() => {
    lo.group.userData.reviewModelUrl = full ? url : lodOf(url);
    castShadows(lo.group, shadows);
  }, [lo, shadows, full, url]);
  useEffect(() => {
    onMeshes(
      near
        ? [...morphMeshes(lo.group), ...morphMeshes(near.group)]
        : morphMeshes(lo.group),
      near?.lift ?? lo.lift,
    );
  }, [lo, near, onMeshes]);
  useEffect(
    () => () => {
      onMeshes(null, 0);
      lo.materials.forEach((m) => m.dispose());
    },
    [lo, onMeshes],
  );
  return (
    <>
      <primitive object={lo.group} />
      {wantNear && !full && (
        <Suspense fallback={null}>
          <NearPart
            url={nearUrl}
            bones={bones}
            tint={tint}
            onBuilt={setNear}
            motion={motion}
          />
        </Suspense>
      )}
    </>
  );
}

/** The two tights finishes share a fitted mesh. Only fishnets need a mask. */
function FishnetPart(
  props: Omit<Parameters<typeof Part>[0], "tint"> & { color: string },
) {
  const alphaMap = useTexture(`${MODELS}/fishnet-mask.webp`);
  const { color, ...part } = props;
  return <Part {...part} tint={{ color, kind: "fishnet", alphaMap }} />;
}

/** The full-detail part, fetched on demand; it hands itself up when built. */
function NearPart({
  url,
  bones,
  tint,
  onBuilt,
  motion,
}: {
  url: string;
  bones: Map<string, THREE.Bone>;
  tint: Tint;
  onBuilt: (part: Built | null) => void;
  motion?: ClothMotion | undefined;
}) {
  const gltf = useGLTF(url);
  // the glossy hair shading and its soft-edge pass are for capable GPUs
  const rich = useDetail() !== "low";
  const { shadows } = useGraphics();
  const { color, kind, alphaMap, fabric, tieColor } = tint;
  const part = useMemo(
    () =>
      buildPart(
        gltf.scene,
        bones,
        { color, kind, alphaMap, fabric, tieColor },
        rich,
        motion,
        url,
      ),
    [gltf, bones, color, kind, alphaMap, fabric, tieColor, rich, motion, url],
  );
  useEffect(() => {
    castShadows(part.group, shadows);
  }, [part, shadows]);
  useEffect(() => {
    // hidden until Part decides, so it never shows alongside the twin
    part.group.visible = false;
    part.group.userData.reviewModelUrl = url;
    onBuilt(part);
    return () => {
      onBuilt(null);
      part.materials.forEach((m) => m.dispose());
    };
  }, [part, onBuilt, url]);
  return <primitive object={part.group} />;
}

const imageIds = new WeakMap<object, number>();
let nextImageId = 0;
/** A stable id per decoded image, for the atlas cache key. */
const imageId = (image: object) => {
  let id = imageIds.get(image);
  if (id === undefined) imageIds.set(image, (id = nextImageId++));
  return id;
};

type AtlasImage = ImageBitmap | HTMLImageElement | HTMLCanvasElement;
const isAtlasImage = (image: unknown): image is AtlasImage =>
  (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) ||
  (typeof HTMLImageElement !== "undefined" &&
    image instanceof HTMLImageElement) ||
  (typeof HTMLCanvasElement !== "undefined" &&
    image instanceof HTMLCanvasElement);

/**
 * The far twins' detail maps drawn into one texture, shared by every doll
 * wearing the same garments (colors are per vertex, so they don't matter).
 * glTF maps aren't flipped, so neither is the atlas: v runs down.
 */
const atlases = new RefCache<THREE.CanvasTexture, readonly AtlasImage[]>(
  (_key, images) => {
    const cols = atlasCols(images.length);
    const cell = Math.floor(ATLAS / cols);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = cell * cols;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      images.forEach((image, i) =>
        ctx.drawImage(
          image,
          (i % cols) * cell,
          Math.floor(i / cols) * cell,
          cell,
          cell,
        ),
      );
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  },
  (texture) => texture.dispose(),
  8,
);

/** A worn garment: its model, tint and worn-part key (partsFor). */
type Garment = {
  key: string;
  url: string;
  color: string;
  fabric?: string | undefined;
};

/**
 * A doll's garments, far and near. The low-poly twins merge into one mesh,
 * one draw call however many layers she wears (mergeGarments; kept apart
 * only if they can't share a skeleton). Each full model is fetched once she
 * first comes within LOD range, as Part does for one part, and the twin
 * stays on until all of them have arrived. Remount it (a key) when the
 * garments change, so the doll hides until the new ones load.
 */
function Garments({
  garments,
  shoeTuck,
  bones,
  far,
  track,
  motion,
}: {
  garments: readonly Garment[];
  shoeTuck?: string | undefined;
  bones: Map<string, THREE.Bone>;
  far: { current: boolean };
  track: (key: string) => (meshes: THREE.Mesh[] | null, lift: number) => void;
  motion: ClothMotion;
}) {
  const gltfs = useGLTF(garments.map((g) => lodOf(g.url)));
  const highDetail = useDetail() === "high";
  const { shadows } = useGraphics();
  const tints = garments.map((g) => g.color).join(",");
  const lo = useMemo(() => {
    const colors = tints.split(",");
    const built = gltfs.map((gltf, i) =>
      buildPart(
        gltf.scene,
        bones,
        { color: colors[i] ?? "#ffffff", kind: "cloth" },
        false,
      ),
    );
    // every piece with its detail map's image, if it has one
    const pieces = built.flatMap((b, i) =>
      b.group.children.filter(isSkinnedMesh).map((mesh) => {
        const image: unknown =
          mesh.material instanceof THREE.MeshStandardMaterial
            ? mesh.material.map?.image
            : null;
        return {
          mesh,
          color: colors[i] ?? "#ffffff",
          image: isAtlasImage(image) ? image : null,
        };
      }),
    );
    const images = [
      ...new Set(pieces.flatMap((p) => (p.image ? [p.image] : []))),
    ];
    const atlasKey = images.map(imageId).join(",");
    // The opaque atlas fills transparent texels with white. Keep fishnet
    // separates on their own cutout materials, even on the distant doll.
    const cutout = pieces.some(
      ({ mesh }) =>
        mesh.material instanceof THREE.MeshStandardMaterial &&
        mesh.material.alphaTest > 0,
    );
    const merged = cutout
      ? null
      : mergeGarments(
          pieces.map(({ mesh, color, image }) => ({
            mesh,
            color,
            rect: images.length
              ? atlasRect(
                  image ? images.indexOf(image) : images.length,
                  images.length,
                )
              : undefined,
          })),
          shoeTuck,
        );
    const group = new THREE.Group();
    if (!merged) {
      for (const b of built) group.add(b.group);
      return {
        group,
        materials: built.flatMap((b) => b.materials),
        own: null,
        skeleton: null,
        atlas: null,
      };
    }
    for (const b of built) b.materials.forEach((m) => m.dispose());
    group.add(merged);
    const mat = merged.material;
    return {
      group,
      materials: Array.isArray(mat) ? mat : [mat],
      own: merged.geometry,
      // its own skeleton (the bones are the body's): the bone texture goes
      skeleton: merged.skeleton,
      // taken from the shared atlas cache when committed (an effect), so
      // a render React throws away never holds a reference
      atlas: images.length ? { key: atlasKey, images } : null,
    };
  }, [gltfs, bones, tints, shoeTuck]);
  useEffect(
    () => () => {
      lo.materials.forEach((m) => m.dispose());
      lo.own?.dispose();
      lo.skeleton?.dispose();
    },
    [lo],
  );
  useEffect(() => {
    const { atlas } = lo;
    const mat = lo.materials[0];
    if (!atlas || !(mat instanceof THREE.MeshStandardMaterial)) return;
    mat.map = atlases.acquire(atlas.key, atlas.images);
    mat.needsUpdate = true;
    return () => atlases.release(atlas.key);
  }, [lo]);
  useEffect(() => {
    castShadows(lo.group, shadows);
  }, [lo, shadows]);
  const [wantNear, setWantNear] = useState(false);
  const [nears, setNears] = useState<ReadonlyMap<string, Built>>(new Map());
  const ready = garments.every((g) => nears.has(g.url));
  // a plain array for the frame loop, which allocates nothing
  const nearGroups = useMemo(
    () => [...nears.values()].map((n) => n.group),
    [nears],
  );
  // one stable hand-up per garment
  const onBuilt = useMemo(() => {
    const made = new Map<string, (part: Built | null) => void>();
    return (url: string) => {
      let fn = made.get(url);
      if (!fn) {
        fn = (part) =>
          setNears((old) => {
            const next = new Map(old);
            if (part) next.set(url, part);
            else next.delete(url);
            return next;
          });
        made.set(url, fn);
      }
      return fn;
    };
  }, []);
  useFrame(() => {
    if (!wantNear && !far.current) setWantNear(true);
    const showLo = far.current || !ready;
    lo.group.userData.nearPending = !far.current && !ready;
    if (lo.group.visible !== showLo) lo.group.visible = showLo;
    for (let i = 0; i < nearGroups.length; i++) {
      const group = nearGroups[i];
      if (group && group.visible === showLo) group.visible = !showLo;
    }
  });
  useEffect(() => {
    const loMeshes = morphMeshes(lo.group);
    garments.forEach((g, i) => {
      const near = nears.get(g.url);
      track(g.key)(
        [
          ...(i === 0 ? loMeshes : []),
          ...(near ? morphMeshes(near.group) : []),
        ],
        0,
      );
    });
    return () => {
      for (const g of garments) track(g.key)(null, 0);
    };
  }, [lo, nears, garments, track]);
  return (
    <>
      <primitive object={lo.group} />
      {wantNear &&
        garments.map((g) => (
          <Suspense key={g.url} fallback={null}>
            <NearPart
              url={highDetailUrl(g.url, highDetail)}
              bones={bones}
              tint={{ color: g.color, kind: "cloth", fabric: g.fabric }}
              onBuilt={onBuilt(g.url)}
              motion={motion}
            />
          </Suspense>
        ))}
    </>
  );
}

/** Sets whether every mesh under `group` casts the key light's shadow. */
function castShadows(group: THREE.Object3D, on: boolean) {
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = on;
  });
}

/** A part's scene re-bound to the body's bones, with the doll's materials. */
function buildPart(
  scene: THREE.Object3D,
  bones: Map<string, THREE.Bone>,
  tint: Tint,
  rich: boolean,
  motion?: ClothMotion,
  url = "",
) {
  {
    if (motion) scene.updateMatrixWorld(true);
    const meshes: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => {
      if (isSkinnedMesh(o)) meshes.push(o);
    });
    const sourceColor = meshes
      .map((mesh): unknown =>
        mesh.material instanceof THREE.MeshStandardMaterial ||
        mesh.material instanceof THREE.MeshBasicMaterial
          ? mesh.material.userData.hair_source_color
          : undefined,
      )
      .find(
        (value): value is string =>
          typeof value === "string" && /^#[0-9a-f]{6}$/.test(value),
      );
    const group = new THREE.Group();
    const materials: THREE.Material[] = [];
    let lift = 0;
    scene.traverse((o) => {
      const v: unknown = o.userData.lift;
      if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 0.25)
        lift = v;
    });
    for (const src of meshes) {
      const mesh = src.clone();
      const skeleton = new THREE.Skeleton(
        src.skeleton.bones.map((b) => bones.get(b.name) ?? b),
        src.skeleton.boneInverses,
      );
      mesh.bind(skeleton, src.bindMatrix);
      // exports can carry non-zero default weights; the doll sets its own
      mesh.morphTargetInfluences?.fill(0);
      mesh.frustumCulled = false;
      const old =
        src.material instanceof THREE.MeshStandardMaterial
          ? src.material
          : null;
      const sourceHair =
        tint.kind === "hair"
          ? cloneSourceHairMaterial(src.material, tint.color, tint.tieColor)
          : null;
      // Draw opted-in translucent scalp layers before the strands that cover them.
      if (sourceHair?.userData.hair_source_underlay === true)
        mesh.renderOrder = -1;
      const hasShade = Boolean(src.geometry.getAttribute("color"));
      // a pack style's scalp cap is its own material (pack_hair.py): its
      // polygons are big and its UVs arbitrary, so strand shine on it
      // lights whole facets silver (the Quiff's forehead patch)
      const strands = !old?.name.endsWith("_cap");
      // glTF marks cut-out parts as blend or mask; an opaque one keeps its fill
      const cutout = Boolean(old && (old.transparent || old.alphaTest > 0));
      // the hair shine runs across each strand: it needs the cards' real
      // tangents (shared geometry, so once per part), kept under their own
      // name so no material takes them for a normal-map frame
      const g = src.geometry;
      if (
        tint.kind === "hair" &&
        !sourceHair &&
        strands &&
        cutout &&
        old?.map &&
        !g.getAttribute("hairTangent") &&
        g.index &&
        g.getAttribute("normal") &&
        g.getAttribute("uv")
      ) {
        g.computeTangents();
        const t = g.getAttribute("tangent");
        // a card triangle with no UV area has no tangent: computeTangents
        // leaves NaN or zero there, and the shine would flash white or black
        // across it. Give those vertices a straight-down strand instead.
        for (let i = 0; i < t.count; i++) {
          const len = Math.hypot(t.getX(i), t.getY(i), t.getZ(i));
          if (
            !Number.isFinite(len) ||
            len < 1e-6 ||
            !Number.isFinite(t.getW(i))
          )
            t.setXYZW(i, 0, -1, 0, 1);
        }
        g.setAttribute("hairTangent", t);
        g.deleteAttribute("tangent");
      }
      // a belt's buckle, rings and studs keep their metal, whatever the dye
      const hardware = HARDWARE[old?.name ?? ""];
      const net = old?.name.startsWith("fishnet_") ?? false;
      const maps =
        tint.kind === "cloth" && !net && !hardware
          ? fabricMapsFor(tint.fabric, g, rich)
          : null;
      // A garment's own UV detail stays in place when it uses its default
      // weave. Add only the shared relief unless no authored color exists.
      const defaultMaps =
        rich && !maps && tint.kind === "cloth" && !net && !hardware
          ? fabricMapsFor(defaultFabric(old?.name), g)
          : null;

      const mat = sourceHair
        ? sourceHair
        : tint.kind === "hair"
          ? hairMaterial(
              tint.color === "original" && sourceColor
                ? sourceColor
                : tint.color,
              old?.map ?? null,
              hasShade,
              rich,
              cutout,
              strands,
              keptNormal(old),
            )
          : hardware
            ? new THREE.MeshStandardMaterial(hardware)
            : new THREE.MeshStandardMaterial({
                map: old?.map ?? null,
                color: tint.kind === "keep" ? "#ffffff" : tint.color,
                roughness: tint.kind === "gloss" ? 0.22 : 0.8,
                ...(tint.kind === "cloth" ? feelOf(old?.name) : undefined),
                ...(tint.kind === "cloth" && maps
                  ? fabricLook(maps, rich)
                  : undefined),
                ...(defaultMaps
                  ? {
                      ...defaultMaps.feel,
                      ...fabricRelief(defaultMaps),
                      map: old?.map ?? defaultMaps.map,
                    }
                  : undefined),
                ...(rich && tint.kind === "cloth" && !maps && old?.normalMap
                  ? keptNormal(old)
                  : undefined),
                ...(tint.kind === "sheer"
                  ? { transparent: true, opacity: 0.4, depthWrite: false }
                  : undefined),
                ...(net
                  ? { alphaTest: 0.35, alphaToCoverage: true }
                  : undefined),
                ...(tint.kind === "fishnet"
                  ? {
                      alphaMap: tint.alphaMap ?? null,
                      alphaTest: 0.35,
                      alphaToCoverage: true,
                    }
                  : undefined),
              });
      if (maps && mat instanceof THREE.MeshStandardMaterial && !hardware)
        keepDetail(mat, old?.map ?? null);
      materials.push(mat);
      mesh.material = mat;
      const profile = motion
        ? clothProfile(url, src.userData.clothSpring, tint.kind === "hair")
        : null;
      if (motion && profile) {
        const depth = attachClothMotion(mesh, src, mat, profile, motion);
        if (depth) materials.push(depth);
      }
      group.add(mesh);
    }
    return { group, materials, lift };
  }
}

/** Applies the art settings' per-bone scales (the original scale times the edit) to the doll's bones. */
function applyArtBoneScales(
  edits: readonly {
    bone: THREE.Bone;
    original: THREE.Vector3;
    scale: readonly number[] | undefined;
  }[],
) {
  for (const edit of edits) {
    if (edit.scale)
      edit.bone.scale.set(
        edit.original.x * (edit.scale[0] ?? 1),
        edit.original.y * (edit.scale[1] ?? 1),
        edit.original.z * (edit.scale[2] ?? 1),
      );
  }
}

/** Glossy animated droplet beneath the nose while sick (hidden when masked). */
function NoseDrip({
  bones,
  restInverse,
  male,
}: {
  bones: ReadonlyMap<string, THREE.Bone>;
  restInverse: ReadonlyMap<string, THREE.Matrix4>;
  male: boolean;
}) {
  const drop = useRef<THREE.Mesh | null>(null);
  const basePos = useRef(new THREE.Vector3());
  const dirDown = useRef(new THREE.Vector3(0, -1, 0));

  useEffect(() => {
    const head = bones.get(BONE.head);
    const inv = restInverse.get(BONE.head);
    if (!head || !inv) return;
    const geom = new THREE.SphereGeometry(0.0055, 8, 8);
    const mat = new THREE.MeshStandardMaterial({
      color: "#dff4ff",
      transparent: true,
      opacity: 0.72,
      roughness: 0.08,
      metalness: 0,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = "cold-nose-drip";
    mesh.visible = false;
    basePos.current.set(0.004, male ? 1.62 : 1.545, 0.108).applyMatrix4(inv);
    dirDown.current.set(0, -1, 0).transformDirection(inv);
    mesh.position.copy(basePos.current);
    head.add(mesh);
    drop.current = mesh;
    return () => {
      head.remove(mesh);
      geom.dispose();
      mat.dispose();
      drop.current = null;
    };
  }, [bones, restInverse, male]);

  useFrame(({ clock }) => {
    const mesh = drop.current;
    if (!mesh) return;
    const now = Date.now();
    const stage = coldStage(coldDesk.cold, now);
    const show =
      !coldDesk.cold.masked &&
      !symptomsSuppressed(coldDesk.cold, now) &&
      !tissueReady(coldDesk.cold, now) &&
      (stage === "mild" || stage === "severe" || stage === "flu");
    if (!show) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const period = stage === "flu" ? 0.85 : stage === "severe" ? 1.2 : 2.6;
    const phase = (clock.elapsedTime % period) / period;
    const fall =
      phase *
      phase *
      (stage === "flu" ? 0.058 : stage === "severe" ? 0.045 : 0.022);
    const size =
      (stage === "flu" ? 1.3 : stage === "severe" ? 1.15 : 0.85) *
      (0.5 + 0.5 * phase);
    mesh.position.copy(basePos.current).addScaledVector(dirDown.current, fall);
    mesh.scale.set(size * 0.8, size * 1.35, size * 0.8);
  });

  return null;
}

/**
 * The 3D doll. `look` is her appearance; `body` the closet's shape sliders;
 * `swim` swimwear that replaces the outfit; `mood`, `dance`, `couple`,
 * `partnerFace`, `hold` choose her clip or pose; `walk` is the mover's shared
 * state; `seed` varies strangers (face, makeup, jewelry, idle timing);
 * `own` marks the player's doll (full-rate animation, gaze into the camera,
 * her live drink/dose/cold effects); `boxing` adds gloves; `buzzed` makes her
 * sway with the local buzz; `under` is a peer's felt substance; `masked` a face
 * mask; `still`/`frozen` hold her calm or fully still; `bare` removes clothes;
 * `capture` makes her deterministic with readiness flags for the lab's
 * screenshots; `appearance`/`onAppearanceParts` are the lab's art overrides.
 * She stays hidden until her outfit, hair, shoes and jewelry have loaded.
 * Extra props go to the root group.
 */
export function HumanDoll({
  look: selectedLook,
  swim = null,
  mood,
  dance = "groove",
  couple,
  partnerFace,
  hold: picked,
  boxing = false,
  buzzed = false,
  under,
  walk,
  seed = 0,
  own = false,
  joins = true,
  still = false,
  frozen = false,
  bare = false,
  masked = false,
  capture = false,
  body: selectedShape = DEFAULT_BODY,
  appearance = SAVED_APPEARANCE,
  onAppearanceParts,
  ...rest
}: Props) {
  // NPC looks carry no face, so their seed picks one
  const baseline = appearance.defaults?.[bodyOf(selectedLook)];
  const shape = useMemo(
    () =>
      baseline && !onAppearanceParts
        ? bodyWithBaseline(selectedShape, baseline.body)
        : selectedShape,
    [baseline, onAppearanceParts, selectedShape],
  );
  const look = useMemo(() => {
    if (!baseline || onAppearanceParts) return selectedLook;
    const base = decodeFace(baseline.face);
    if (!base) return selectedLook;
    const face = {
      ...(selectedLook.face || !seed ? faceOf(selectedLook) : seededFace(seed)),
    };
    for (const slider of FACE_SLIDERS)
      face[slider.id] = Math.max(
        -1,
        Math.min(
          1,
          Math.round(
            (face[slider.id] + base[slider.id] - DEFAULT_FACE[slider.id]) * 10,
          ) / 10,
        ),
      );
    if (face.figure === DEFAULT_FACE.figure) face.figure = base.figure;
    return { ...selectedLook, face: encodeFace(face) };
  }, [baseline, onAppearanceParts, selectedLook, seed]);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const heightScale = bodyScales(shape).height;
  const [ownMasked, setOwnMasked] = useState(() => own && coldDesk.cold.masked);
  useEffect(() => {
    if (!own) return;
    const id = window.setInterval(() => {
      setOwnMasked((prev) =>
        prev === coldDesk.cold.masked ? prev : coldDesk.cold.masked,
      );
    }, 250);
    return () => window.clearInterval(id);
  }, [own]);
  const showMask = masked || (own && ownMasked);
  // a kiss with someone taller or shorter: this doll's share of meeting them
  const ownFace = faceHeight(look, shape);
  const ownDepth = faceDepth(look);
  const reach = useMemo(
    () =>
      partnerFace === undefined
        ? null
        : reachFor(ownFace, partnerFace, ownDepth),
    [ownFace, ownDepth, partnerFace],
  );
  const detail = useDetail();
  const { shadows, lod } = useGraphics();
  const lowDetail = detail === "low";
  const lowTierNpc = lowDetail && !own;
  const fullOwn = own; // the player never drops to the far body or a twin, on any tier
  const [lodNear, lodFar] = dollLodRange(detail, lod, own);
  const gearOn = scuba.use().wearing;
  const root = useRef<THREE.Group>(null);
  const face = useMemo(
    () => (look.face || !seed ? faceOf(look) : seededFace(seed)),
    [look, seed],
  );
  // NPC looks carry no makeup either; their seed picks a polished one
  const painted = useMemo(
    () =>
      look.makeup || !seed
        ? look
        : { ...look, makeup: encodeMakeup(seededMakeup(seed)) },
    [look, seed],
  );
  const body = useBody(
    painted,
    face.eyeColor,
    face.eyeColorRight,
    face.irisSize,
    face.limbalRing,
    face.irisPattern,
  );
  // on Realistic every doll casts the key light's shadow; each part sets its
  // own when it mounts, so only the body is covered here
  useEffect(() => {
    if (root.current) castShadows(root.current, shadows);
  }, [body, shadows]);
  const gait = gaitOf(
    look.gait ?? (seed ? NPC_GAITS[seed % NPC_GAITS.length] : undefined),
  );
  const captureClip = capture
    ? captureClipFor(gait, Boolean(walk), mood === "pose" ? picked : undefined)
    : undefined;
  useEffect(() => {
    if (captureClip) void loadPack(body.key, captureClip.pack);
  }, [body.key, captureClip]);
  const pending = capture ? <group name="appearance-pending" /> : null;
  const piercingCode = look.piercings;
  const piercings = useMemo(
    () => piercingsOf({ piercings: piercingCode }),
    [piercingCode],
  );
  // the seeded look's, so strangers wear their glasses too
  const glasses = makeupOf(painted);
  // strangers (seeded dolls) come with a few pieces, as with their makeup;
  // each worn doll costs up to four draw calls, so low-tier strangers go bare
  const jewelryCode =
    look.jewelry ??
    (seed && !lowTierNpc ? encodeJewelry(seededJewelry(seed)) : undefined);
  // whether she has shown yet (see the readiness check)
  const shown = useRef(false);
  const jewelry = useMemo(
    () => jewelryOf({ jewelry: jewelryCode }),
    [jewelryCode],
  );
  // stable while the look is, so the garments effect runs only on a change
  const parts = useMemo(() => partsFor(look, swim, bare), [look, swim, bare]);
  const jewelryWear = useMemo(
    () => (swim || bare ? {} : wearOf(look)),
    [look, swim, bare],
  );
  const splitJewelry =
    onAppearanceParts !== undefined ||
    Object.keys(appearance.parts).some((key) => key.startsWith("jewelry:"));
  const jewelrySets = useMemo(
    () =>
      splitJewelry
        ? JEWELRY_SLOTS.flatMap(({ id }) => {
            const worn = jewelry[id];
            return worn
              ? [
                  {
                    key: `jewelry:${id}:${worn.piece}${modelSuffix(look)}`,
                    jewelry: { ...NO_JEWELRY, [id]: worn },
                  },
                ]
              : [];
          })
        : [{ key: "jewelry", jewelry }],
    [splitJewelry, jewelry, look],
  );

  // how her right hand holds a carried bag, if she carries one
  const held = useMemo(
    () => (swim || bare ? null : gripOf(wearOf(look).bag?.id)),
    [look, swim, bare],
  );
  const tuckKey = parts.tucks.join(",");
  // the garments remount when what she wears changes, not when it's dyed
  // Transparent tights keep their own draw call so the far atlas can stay opaque.
  const editedGarments = useMemo(
    () =>
      new Set(
        parts.garments
          .filter((garment) => {
            const key = `clothes:${garment.url.split("/").pop() ?? garment.key}`;
            return [
              ...Object.keys(appearance.parts),
              ...Object.keys(appearance.splits ?? {}),
            ].some((entry) => entry === key || entry.startsWith(`${key}/`));
          })
          .map((garment) => garment.key),
      ),
    [parts.garments, appearance.parts, appearance.splits],
  );
  const opaqueGarments = useMemo(
    () =>
      parts.garments.filter(
        (garment) =>
          garment.finish === "cloth" && !editedGarments.has(garment.key),
      ),
    [parts.garments, editedGarments],
  );
  const garmentUrls = opaqueGarments.map((g) => g.url).join(",");
  const tucks = useMemo(() => tuckKey.split(","), [tuckKey]);
  const calm = useReducedMotion();
  const clothMotion = useMemo(() => new ClothMotion(), []);
  // the built walk stride's phase (radians) and the clock time of the next blink
  const phase = useRef(0);
  const blinkAt = useRef(2 + seed);
  // in a kiss (no look into the camera), and its eyes-closed moment: set with
  // the built pose, which a far doll poses only every third frame
  const kiss = useRef({ on: false, shut: false });
  const sampled = useMemo<Pose>(createPose, []);
  // one mixer per body, made and torn down with it
  const anim = useRef<Anim | null>(null);
  useEffect(() => {
    const mixer = new THREE.AnimationMixer(body.scene);
    anim.current = {
      mixer,
      action: null,
      playing: "",
      built: 1,
      posture: null,
      since: 0,
      trans: null,
      transPlay: { id: "", rate: 1, offset: 0 },
      loco: createLoco(),
      run: null,
      jumped: -1,
      reacted: -1,
      beatBpm: -1,
      beatStart: -1,
    };
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(body.scene);
      anim.current = null;
    };
  }, [body]);
  // the pose code writes plain groups; their transforms go onto the bones
  const proxy = useMemo(() => {
    const rig: Rig = {};
    for (const j of JOINTS) rig[j] = new THREE.Group();
    return rig;
  }, []);
  const bodyMeshes = useMemo(() => morphMeshes(body.scene), [body]);
  const editParts =
    Boolean(onAppearanceParts) || Object.keys(appearance.parts).length > 0;
  const bodyAppearanceMeshes = useMemo(() => {
    if (!editParts) return [];
    const meshes: THREE.Mesh[] = [];
    body.scene.traverse((node) => {
      if (isMesh(node)) meshes.push(node);
    });
    return meshes;
  }, [body, editParts]);
  const appearanceEdits = useMemo(() => new AppearanceEdits(), []);
  const partsCallback = useRef(onAppearanceParts);
  useEffect(() => {
    partsCallback.current = onAppearanceParts;
  }, [onAppearanceParts]);
  const appearanceKeys = useMemo(() => {
    const keys = new Map<string, string>();
    const build = look.body === "masculine" ? "masculine" : "feminine";
    keys.set("body", `body:${build}`);
    keys.set("hair", `hair:${look.hairStyle}${modelSuffix(look)}`);
    keys.set("shoes", `shoes:${shoesOf(look)}${modelSuffix(look)}`);
    keys.set("jewelry", `jewelry:${jewelryCode}${modelSuffix(look)}`);
    for (const g of parts.garments)
      keys.set(g.key, `clothes:${g.url.split("/").pop() ?? g.key}`);
    return keys;
  }, [look, parts, jewelryCode]);
  useEffect(() => {
    if (!editParts) return;
    appearanceEdits.update(appearance);
    appearanceEdits.register(
      appearanceKeys.get("body") ?? "body",
      bodyAppearanceMeshes,
      body.scene,
    );
    for (const [key, meshes] of worn.current)
      if (meshes.length)
        appearanceEdits.register(appearanceKeys.get(key) ?? key, meshes);
    partsCallback.current?.(appearanceEdits.list());
    return () => appearanceEdits.dispose();
  }, [
    appearance,
    appearanceEdits,
    appearanceKeys,
    editParts,
    bodyAppearanceMeshes,
    body.scene,
  ]);
  const boneOriginals = useMemo(
    () =>
      new Map(
        [...body.bones.values()].map((bone) => [bone.name, bone.scale.clone()]),
      ),
    [body],
  );
  const boneEdits = useMemo(() => {
    const build = look.body === "masculine" ? "masculine" : "feminine";
    return [...body.bones.values()].map((bone) => ({
      bone,
      original: boneOriginals.get(bone.name) ?? bone.scale.clone(),
      scale: appearance.bones[`${build}/${bone.name}`],
    }));
  }, [body, appearance.bones, look.body, boneOriginals]);
  useEffect(
    () => () => {
      for (const edit of boneEdits) edit.bone.scale.copy(edit.original);
    },
    [boneEdits],
  );

  // each worn part's morph meshes by key (hair, shoes, garment slots,
  // glasses, lashes, jewelry), and the flat list (body meshes first) the
  // shape keys and expressions are written to; a part's mount or unmount
  // replaces the list, which is how the frame loop notices a change
  const worn = useRef(new Map<string, THREE.Mesh[]>());
  const wornList = useRef<THREE.Mesh[]>([]);
  // every face and body key with its value (dollShapeKeys)
  // and the trouser legs and legwear tucked into the shoes worn (the
  // garments' in_<shoe> keys, doll_outfits.py into_shoes); under a jacket
  // the top is pressed in to clear it (under_outer, doll_outfits.py layer)
  const shoe = shoesOf(look);
  const shod = swim ? null : shoe;
  const hasLegwear = !swim && Boolean(wearOf(look).legwear);
  const hasOuter = !swim && Boolean(wearOf(look).outer);
  const shapeKeys = useMemo(
    () => [
      ...dollShapeKeys(face, shape),
      ...SHOES.map(({ id }) => [`in_${id}`, id === shod ? 1 : 0] as const),
      ["no_socks", hasLegwear ? 1 : 0] as const,
      ["under_outer", hasOuter ? 1 : 0] as const,
    ],
    [face, shape, shod, hasLegwear, hasOuter],
  );
  // the mesh list and shape-key list last written to the morphs (see updateShapeAndBlink)
  const shapedFor = useRef<THREE.Mesh[] | null>(null);
  const shapedWith = useRef<typeof shapeKeys | null>(null);
  // how far the shoes' soles raise the whole doll (meters)
  const lift = useRef(0);
  // read by each worn part, to swap in its low-poly twin
  // start far, so nobody fetches full parts before their first LOD check
  const farParts = useRef(true);
  // whether the far body is showing (kept separately because the lab's edit mode forces re-evaluation)
  const farBody = useRef(false);
  // her head's pose before she looked into the camera, put back each frame
  const gaze = useMemo(() => ({ kept: new THREE.Quaternion(), on: false }), []);
  // last value written to each expression morph (blink, smile, gurn) and the
  // mesh list it was written to: the morphs are rewritten only on a change
  const lidShown = useRef(-1);
  const lidMeshes = useRef<THREE.Mesh[] | null>(null);
  const smileShown = useRef(-1);
  const smileMeshes = useRef<THREE.Mesh[] | null>(null);
  const gurnShown = useRef(-1);
  const gurnMeshes = useRef<THREE.Mesh[] | null>(null);
  // a far doll's skeleton updates every third frame (thinned): the time owed
  const owed = useRef({ dt: 0, tick: 0 });
  useEffect(() => {
    if (own) setData(gl.domElement.dataset, "avatar", "loading");
    return () => {
      if (own) delete gl.domElement.dataset.avatar;
    };
  }, [own, gl]);

  // one stable callback per worn-part key (hair, shoes, each garment slot)
  const track = useMemo(() => {
    const made = new Map<
      string,
      (meshes: THREE.Mesh[] | null, up: number) => void
    >();
    return (key: string) => {
      let fn = made.get(key);
      if (!fn) {
        fn = (meshes, up) => {
          if (meshes) worn.current.set(key, meshes);
          else worn.current.delete(key);
          if (key.startsWith("jewelry:")) {
            if (jewelrySets.every((set) => worn.current.has(set.key)))
              worn.current.set("jewelry", []);
            else worn.current.delete("jewelry");
          }
          if (key === "shoes") lift.current = up;
          wornList.current = [
            ...bodyMeshes,
            ...[...worn.current.values()].flat(),
          ];
          // Part load/unload callbacks run in effects, outside the frame loop.
          const artKey = appearanceKeys.get(key) ?? key;
          if (editParts) {
            appearanceEdits.register(artKey, meshes);
            partsCallback.current?.(appearanceEdits.list());
          }
          invalidate();
        };
        made.set(key, fn);
      }
      return fn;
    };
  }, [
    bodyMeshes,
    invalidate,
    appearanceKeys,
    appearanceEdits,
    jewelrySets,
    editParts,
  ]);

  useEffect(() => {
    wornList.current = [...bodyMeshes, ...[...worn.current.values()].flat()];
    body.tuck.wear(tucks);
    invalidate();
  }, [body, bodyMeshes, tucks, invalidate]);

  /** Hides the doll until every worn part has loaded; sets the lab's capture flag and the player's `data-avatar`. */
  function updateVisibility(state: RootState) {
    // never show the body before its outfit (or swimsuit), hair, shoes and
    // jewelry have loaded: a doll stays hidden while they're still downloading
    // (jewelry only before she first shows, so a pick in the mirror never
    // hides her)
    const ready = isDollReady(
      worn.current,
      parts,
      shown.current ? undefined : jewelryCode,
    );
    if (ready) shown.current = true;
    if (root.current) {
      root.current.visible = ready;
      if (capture) {
        root.current.userData.captureReady =
          ready &&
          body.skin.map !== null &&
          body.eye.map !== null &&
          (!captureClip || anim.current?.playing === captureClip.id) &&
          (glasses.glasses === "none" || worn.current.has("glasses")) &&
          (!isMeshLash(glasses.lashes) || worn.current.has("lashes"));
      }
    }
    if (own)
      setData(
        state.gl.domElement.dataset,
        "avatar",
        ready ? "ready" : "loading",
      );
  }

  /** Swaps between the full body and the far low-poly body by distance (with hysteresis), and sets which cover-mask texel range the skin reads. */
  function updateLod(state: RootState) {
    // far dolls swap to the low-poly body; the gap is hysteresis
    if (root.current && body.far) {
      // last frame's world matrix is close enough for picking a LOD, and
      // reading it costs nothing (getWorldPosition re-walks every parent)
      worldPos.setFromMatrixPosition(root.current.matrixWorld);
      const d = worldPos.distanceTo(state.camera.position);
      const wasFar = editParts ? farBody.current : body.far.visible;
      const isFar = d > (wasFar ? lodNear : lodFar);
      if (isFar !== wasFar || editParts) {
        farBody.current = isFar;
        body.far.visible = isFar;
        body.tuckBase.value = isFar ? body.tuck.farBase : 0;
        for (const m of body.near) m.visible = !isFar;
        for (const m of body.eyeballs) m.visible = !isFar;
        if (body.farEyes) body.farEyes.visible = isFar;
      }
      farParts.current = isFar;
    }
  }

  /** The doll's posture this frame; on a change starts the joining clip (sitting down, standing up) if its pack is loaded, else asks for the pack. */
  function updatePosture(
    a: Anim,
    now: number,
    pace: number,
    afloatNow: boolean,
    clips: ReturnType<typeof clipsFor>,
  ): Posture {
    // sitting down or standing up plays a joining clip once, then the
    // posture's own loop; walking away cancels it
    const posture = postureOf({
      speed: pace,
      mood,
      seated: gait.seated,
      afloat: afloatNow,
    });
    if (a.posture !== posture) {
      const joining =
        a.posture && joins ? pickTransition(a.posture, posture, seed) : null;
      a.posture = posture;
      a.since = now;
      a.trans = null;
      if (joining && clips) {
        if (packsFor(body.key).has(joining.pack))
          a.trans = {
            id: joining.id,
            until: now + joining.seconds,
            rate: joining.rate,
          };
        else void loadPack(body.key, joining.pack);
      }
    }
    if (a.trans && (now >= a.trans.until || posture === "move")) a.trans = null;
    return posture;
  }

  /** Starts a set-off, arrival or turn clip over the loop when the locomotion tracker reports one. */
  function updateLocomotion(
    a: Anim,
    state: RootState,
    animDt: number,
    now: number,
    pace: number,
    moving: boolean,
    afloatNow: boolean,
    posture: Posture,
    clips: ReturnType<typeof clipsFor>,
  ) {
    // setting off, arriving and turning play a short clip over the loop
    const around = stepLoco(a.loco, {
      dt: animDt,
      speed: pace,
      yaw: walk?.current.yaw,
      hurry: walk?.current.hurry === true,
      man: body.key !== "",
      // not while a held mood (dancing, posing, a pair's placing) or jump owns her
      busy:
        a.trans !== null ||
        (isJumpClip(a.run?.id) && now < (a.run?.until ?? 0)) ||
        gait.seated ||
        afloatNow ||
        posture === "sit" ||
        !joins ||
        (!moving && mood !== "idle"),
    });
    // read by tests: the last set-off, arrival or turn on the player's doll
    if (around && own) state.gl.domElement.dataset.loco = around.id;
    if (around && clips) {
      if (packsFor(body.key).has(around.pack))
        a.run = { ...around, until: now + around.seconds };
      else void loadPack(body.key, around.pack);
    }
  }

  /** Starts a jump or reaction clip when the mover's counters advance; cancels a standing jump once she walks off. */
  function updateReactions(
    a: Anim,
    now: number,
    moving: boolean,
    clips: ReturnType<typeof clipsFor>,
  ) {
    // a standing Space jump cancels if she walks off; moving jumps play through
    const jumps = walk?.current.jump ?? 0;
    if (a.jumped < 0) a.jumped = jumps;
    else if (jumps !== a.jumped) {
      a.jumped = jumps;
      const wanted = walk?.current.jumpClip ?? "jump";
      const jumpId = clips?.has(wanted) ? wanted : "jump";
      const jump = clipOf(jumpId);
      if (jump && clips?.has(jumpId))
        a.run = {
          id: jumpId,
          until: now + jump.period,
          rate: 1,
          fade: 0.12,
          stay: walk?.current.jumpStay ?? true,
        };
    }
    // a reaction (a flinch, a trip) plays its clip once, wherever she is
    const react = walk?.current.react;
    if (react) {
      if (a.reacted < 0) a.reacted = react.n;
      else if (react.n !== a.reacted) {
        a.reacted = react.n;
        const clip = clipOf(react.id);
        if (clip && clips?.has(react.id))
          a.run = {
            id: react.id,
            until: now + clip.period,
            rate: 1,
            fade: 0.12,
          };
        else if (clip) void loadPack(body.key, clip.pack);
      }
    }
    if (a.run?.stay && moving) a.run = null;
  }

  /** Plays `clip` as asked by `want`: starts it on a change (crossfading from the last, in step with the shared beat for dances) and sets its rate. */
  function playClip(
    a: Anim,
    want: Play,
    clip: THREE.AnimationClip,
    fade: number,
    elapsedTime: number,
  ) {
    const once = a.trans !== null || a.run !== null;
    const isDance = !once && clipOf(want.id)?.kind === "dance";
    let rate = want.rate;
    if (isDance) {
      readDanceClock(danceClockBuf, danceTempoBuf);
      rate = danceRate(danceClockBuf.tempo, clip.duration);
    }
    if (a.playing !== want.id) {
      const next = a.mixer.clipAction(clip);
      next.reset();
      next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = once;
      // a pair dances in step on the shared clock (the follow half a loop
      // behind); everyone else starts their loop somewhere of their own
      const from =
        couple && clipOf(want.id)?.kind !== "walk" ? elapsedTime : seed * 1.37;
      // dances take their place and pace from the shared audio beat clock (sync.ts)
      next.time = once
        ? 0
        : isDance
          ? (syncOffset(
              danceClockBuf.now,
              danceClockBuf.tempo,
              clip.duration,
              rate,
            ) +
              want.offset) %
            clip.duration
          : (from + want.offset) % clip.duration;
      next.play();
      if (a.action && a.action !== next) {
        if (capture) a.action.stop();
        else next.crossFadeFrom(a.action, fade, false);
      }
      a.action = next;
      a.playing = want.id;
      a.beatBpm = isDance ? (danceClockBuf.tempo?.bpm ?? 0) : -1;
      a.beatStart = isDance ? (danceClockBuf.tempo?.startedAt ?? 0) : -1;
    } else if (isDance && a.action) {
      syncDanceBeat(a, a.action, clip, rate, want.offset);
    }
    // walks match the ground (stride.ts); dances match the beat clock (sync.ts)
    if (a.action) a.action.timeScale = rate;
  }

  /** Re-times a playing dance clip when the shared audio tempo changes. */
  function syncDanceBeat(
    a: Anim,
    action: THREE.AnimationAction,
    clip: THREE.AnimationClip,
    rate: number,
    offset: number,
  ) {
    const bpm = danceClockBuf.tempo?.bpm ?? 0;
    const startedAt = danceClockBuf.tempo?.startedAt ?? 0;
    if (a.beatBpm !== bpm || a.beatStart !== startedAt) {
      action.time =
        (syncOffset(
          danceClockBuf.now,
          danceClockBuf.tempo,
          clip.duration,
          rate,
        ) +
          offset) %
        clip.duration;
      a.beatBpm = bpm;
      a.beatStart = startedAt;
    }
  }

  /** Poses the proxy rig (hand-made moves, kisses, the walk before clips load) and lays it over the bones by the built pose's blend weight. */
  function applyBuiltPose(a: Anim, t: number, moving: boolean) {
    if (a.built > 0) {
      const move = mood === "dance" && !moving ? danceMove(dance) : null;
      const beatSync = move !== null && !move.synced && move.groove !== false;
      if (beatSync) readDanceClock(danceClockBuf, danceTempoBuf);
      // a kiss runs on the pair clock; dances run on the audio beat clock
      const mt = move?.synced
        ? pairNow()
        : beatSync
          ? danceTime(danceClockBuf.now, danceClockBuf.tempo, t)
          : t;
      kiss.current.on = move?.synced === true;
      kiss.current.shut = move ? eyesShut(move, mt) : false;
      const danced = !move
        ? null
        : couple
          ? couplePoseAt(move, couple, mt, sampled)
          : poseAt(move, mt, sampled);
      if (danced && move?.synced && reach)
        applyReach(danced, reach, leanIn(danced));
      pose(
        proxy,
        gait.seated ? "sit" : moving ? "walk" : mood,
        beatSync ? mt : t,
        phase.current,
        calm,
        danced,
        0,
        gait,
      );
      body.built.apply(proxy, a.built);
    }
  }

  /** Fades the built pose in or out, undoes last frame's overlays, advances the mixer, then re-applies the built pose. */
  function updatePose(
    a: Anim,
    animDt: number,
    t: number,
    moving: boolean,
    clip: THREE.AnimationClip | undefined,
  ) {
    // the built pose fades in where no clip plays (before the file loads, the
    // hand-made dances and poses for two, the hip-pop) and out where one does
    const built = clip ? 0 : 1;
    if (capture) a.built = built;
    else
      a.built +=
        Math.sign(built - a.built) *
        Math.min(animDt / FADE, Math.abs(built - a.built));
    // the mixer writes a bone only when its value changes: the look into
    // the camera comes off first, so it never piles up under a held pose
    if (gaze.on && body.head) body.head.quaternion.copy(gaze.kept);
    gaze.on = false;
    body.built.restore();
    body.grip.release();
    body.leftGrip.release();
    if (a.action) {
      a.mixer.update(animDt);
      if (capture && walk && clip && a.playing === clip.name) {
        a.action.time = clip.duration / 4;
        a.mixer.update(0);
      }
    }
    kiss.current.on = false;
    kiss.current.shut = false;
    applyBuiltPose(a, t, moving);
  }

  /** Closes the hands on a bag or gloves and drives fabric and hair springs. */
  function updateHeldPartAndHair(
    a: Anim,
    t: number,
    moving: boolean,
    dt: number,
    speed: number,
  ) {
    // a carried bag closes her hand over the clip's (or the built) pose
    if (boxing) {
      body.grip.hold("handle");
      body.leftGrip.hold("handle");
    } else if (held) body.grip.hold(held);
    // Follow the actual playing clip (including dances), with the built
    // stride as a driver while it loads. The two spring links retain a little
    // momentum when a step ends. Seated and swimming poses must stay fitted.
    const danced = mood === "dance" || clipOf(a.playing)?.kind === "dance";
    const active = moving || danced;
    const ph =
      active && a.action
        ? (a.action.time / a.action.getClip().duration) * Math.PI * 2
        : phase.current;
    const enabled =
      !calm &&
      !gait.seated &&
      a.posture !== "sit" &&
      !a.trans &&
      !(own && afloat.on);
    const strength = moving ? Math.min(1, speed / 2.5) : danced ? 0.8 : 0;
    clothMotion.step(dt, ph, strength, enabled && !farParts.current);
    if (body.pony && a.built < 0.5) {
      if (enabled) {
        clothMotion.ponyX.step(
          dt,
          active ? 0.6 + Math.cos(ph) * 0.4 : Math.sin(t * 1.6) * 0.25,
        );
        clothMotion.ponyZ.step(
          dt,
          active ? Math.sin(ph) * 0.6 : Math.sin(t * 1.1) * 0.3,
        );
      } else {
        clothMotion.ponyX.reset();
        clothMotion.ponyZ.reset();
      }
      sway.set(clothMotion.ponyX.tip * 0.2, 0, clothMotion.ponyZ.tip * 0.2);
      body.pony.quaternion
        .copy(body.ponyRest)
        .multiply(turn.setFromEuler(sway));
    } else {
      clothMotion.ponyX.reset();
      clothMotion.ponyZ.reset();
    }
  }

  /** Turns the player's own head toward the camera (or levels it when `still`); saved in `gaze` to be undone next frame. */
  function updateGaze(state: RootState) {
    // her own doll, up close: she looks into the camera (cameraZoom.ts),
    // whatever way the clip has her head, except mid-kiss. A still doll (the
    // dressing room) does not follow the orbiting camera: its head just comes
    // up level, so an idle clip's lowered gaze never hides the face.
    const head = body.head;
    if (own && !kiss.current.on && head?.parent && root.current) {
      const parent = head.parent;
      head.getWorldPosition(headAt);
      head.getWorldQuaternion(headQ);
      headDir.copy(body.headFront).applyQuaternion(headQ);
      let off: number;
      let by: number;
      if (still) {
        toCamera.set(headDir.x, 0, headDir.z);
        if (toCamera.lengthSq() < 1e-6) return;
        toCamera.normalize();
        off = by = headDir.angleTo(toCamera);
      } else {
        toCamera.subVectors(state.camera.position, headAt);
        const near = portraitAmount(toCamera.length());
        toCamera.normalize();
        front.setFromMatrixColumn(root.current.matrixWorld, 2).setY(0);
        const side = Math.abs(
          Math.atan2(toCamera.x, toCamera.z) - Math.atan2(front.x, front.z),
        );
        off = headDir.angleTo(toCamera);
        by = gazeTurn(off, Math.min(side, Math.PI * 2 - side), near);
      }
      if (by > 1e-3) {
        gaze.kept.copy(head.quaternion);
        gaze.on = true;
        // the turn in the world, carried into the head's parent's frame
        gazeQ.setFromUnitVectors(headDir, toCamera);
        gazeQ.slerp(turn.identity(), 1 - by / off);
        parent.getWorldQuaternion(parentQ);
        head.quaternion.premultiply(parentQ);
        head.quaternion.premultiply(gazeQ);
        head.quaternion.premultiply(parentQ.invert());
      }
    }
  }

  /** The drunk sway and the shoes' lift, applied to the model root. */
  function updateRootSway(t: number) {
    // the mixer writes a bone only when its value changes, so nothing is
    // added onto bones here (a held pose would drift): the drink's sway
    // and the soles' lift go on the model root, which nothing else moves
    const wobble = buzzed ? liveDrunk.wobble : 0;
    body.scene.rotation.set(
      wobble * 0.05 * Math.sin(t * 0.9 + 1),
      0,
      wobble * 0.08 * Math.sin(t * 1.3),
    );
    body.scene.position.set(wobble * 0.02 * Math.sin(t * 1.1), lift.current, 0);
  }

  /** Chooses and plays this frame's clip (jump, reaction, transition or the picker's), then poses, grips, gazes and sways. */
  function updateAnimation(
    a: Anim,
    state: RootState,
    animDt: number,
    t: number,
    speed: number,
    moving: boolean,
    hold: string | undefined,
  ) {
    const clips = clipsFor(body.key);
    // (game time, so ?timescale slows the clips' windows with the clips)
    const now = state.clock.elapsedTime * getTimeScale();
    // the catalog's walk speeds are the woman's stride; his carries farther
    const pace = body.key ? speed / MAN_STRIDE : speed;
    const afloatNow = own && afloat.on;
    const posture = updatePosture(a, now, pace, afloatNow, clips);
    updateLocomotion(
      a,
      state,
      animDt,
      now,
      pace,
      moving,
      afloatNow,
      posture,
      clips,
    );
    updateReactions(a, now, moving, clips);
    // a clip's fade out is as short as its fade in
    let fade = FADE;
    let want: Play | null;
    if (a.trans) {
      a.run = null;
      a.transPlay.id = a.trans.id;
      a.transPlay.rate = a.trans.rate;
      want = a.transPlay;
    } else if (a.run && now < a.run.until) {
      a.transPlay.id = a.run.id;
      a.transPlay.rate = a.run.rate;
      fade = a.run.fade;
      want = a.transPlay;
    } else {
      if (a.run) {
        fade = a.run.fade;
        a.run = null;
      }
      // the player's idles count from when she stopped; a stranger's from
      // the clock, offset by her seed, so a crowd changes out of step
      const stood = own ? now - a.since : t;
      const slot = idleSlot(stood);
      want = pickClip({
        loaded: clips !== null,
        packs: packsFor(body.key),
        own,
        slot,
        into: stood - slot * IDLE_SLOT_SECONDS,
        speed: pace,
        walk: gait.clip,
        mood,
        hold,
        dance,
        couple,
        seed,
        afloat: afloatNow,
        seated: gait.seated,
        carrying: held !== null || still,
        // the player's own drinks and doses are known live; a peer's
        // substance comes in their move action (their drinks don't)
        body: own
          ? bodyFor(getMeters(), getBuzz(), getHangover())
          : under
            ? peakBody(under)
            : null,
      });
      if (want?.need) void loadPack(body.key, want.need);
    }
    const clip = want && want.id ? clips?.get(want.id) : undefined;
    if (want && clip) playClip(a, want, clip, fade, state.clock.elapsedTime);
    updatePose(a, animDt, t, moving, clip);
    updateHeldPartAndHair(a, t, moving, animDt, speed);
    updateGaze(state);
    updateRootSway(t);
  }

  // Blink and smile on every mesh that carries the keys.
  function updateExpressions(tm: number) {
    const closed = tm > blinkAt.current && tm < blinkAt.current + 0.14;
    // open eyes rest with the upper lid a little lowered, not wide and staring
    // only when it changes (or new meshes mount): a dictionary lookup per
    // worn mesh per doll per frame adds up in a crowd
    // molly and cocaine (her own doll only: a peer sends the substance, not
    // its level) open the eyes
    // wide, in fiftieths so the morphs change a few times a second, not every
    // frame; only molly smiles
    const meters = own ? getMeters() : null;
    const molly = meters ? Math.round(meters.molly.level * 50) / 50 : 0;
    const wide = meters
      ? Math.max(
          molly,
          Math.round(meters.cocaine.level * COCAINE_STARE * 50) / 50,
        )
      : 0;
    // weed lowers the lids (heavyLid), and a cold/low energy droops them too
    const heavy = meters ? Math.round(heavyLid(meters) * 50) / 50 : 0;
    const coldNow = own ? Date.now() : 0;
    const coldLid = own
      ? Math.round(coldHeavyLid(coldDesk.cold, coldNow) * 50) / 50
      : 0;
    // red eyes: drug redness is adult-only; cold redness shows for all ages
    const adultRed =
      meters && ADULT_OK ? Math.round(redEyes(meters) * 50) / 50 : 0;
    const coldRed = own
      ? Math.round(coldRedEyes(coldDesk.cold, coldNow) * 50) / 50
      : 0;
    const red = Math.max(adultRed, coldRed);
    if (body.redness.value !== red) {
      body.redness.value = red;
      invalidate();
    }
    const lid =
      closed || kiss.current.shut
        ? 1
        : Math.min(1, REST_LID - wide * WIDE_LID + Math.max(heavy, coldLid));
    if (lidShown.current !== lid || lidMeshes.current !== wornList.current) {
      lidShown.current = lid;
      lidMeshes.current = wornList.current;
      setMorph(wornList.current, "blink", lid);
    }
    if (
      smileShown.current !== molly ||
      smileMeshes.current !== wornList.current
    ) {
      smileShown.current = molly;
      smileMeshes.current = wornList.current;
      setMorph(wornList.current, "smile", Math.min(1, molly * 1.5));
    }
    // molly's big pupils and gurning jaw, less for cocaine and the
    // psychedelics (pupilDilation, jawClench); the clench grinds in and out
    // unless motion is reduced, when it holds; own doll only, behind ADULT_OK
    const adult = meters && ADULT_OK ? meters : null;
    const dilate = adult ? Math.round(pupilDilation(adult) * 50) / 50 : 0;
    if (body.pupil.value !== dilate) {
      body.pupil.value = dilate;
      invalidate();
    }
    const clench = adult ? jawClench(adult) : 0;
    const grind = calm
      ? 0.8
      : 0.65 + 0.35 * Math.sin(tm * GRIND_HZ * Math.PI * 2 + seed);
    const gurn = Math.round(clench * grind * 50) / 50;
    if (gurnShown.current !== gurn || gurnMeshes.current !== wornList.current) {
      gurnShown.current = gurn;
      gurnMeshes.current = wornList.current;
      setMorph(wornList.current, "gurn", gurn);
    }
  }

  /** Writes the face and body shape keys when they or the worn meshes change, and schedules the next blink. */
  function updateShapeAndBlink(tm: number) {
    // face and body shape change rarely: set them only when they, or the
    // worn meshes (parts mount later), change, never every frame
    if (
      shapedFor.current !== wornList.current ||
      shapedWith.current !== shapeKeys
    ) {
      shapedFor.current = wornList.current;
      shapedWith.current = shapeKeys;
      for (const [name, value] of shapeKeys)
        setMorph(wornList.current, name, value);
    }
    if (tm > blinkAt.current + 0.14)
      blinkAt.current = tm + 2.2 + ((seed * 13.7 + tm) % 3.1);
  }

  useFrame((state, rawDt) => {
    const dt = rawDt * getTimeScale();
    updateVisibility(state);
    updateLod(state);
    const t = capture ? 0 : state.clock.elapsedTime + seed * 7.3;
    const speed = walk?.current.speed ?? 0;
    const moving = speed > MOVING;
    // the built stride's phase, for the hand-made walk worn until the clips load
    if (capture) phase.current = Math.PI / 2;
    else
      phase.current += dt * walkPhaseRate(speed, BUILT_STRIDE / gait.cadence);
    // a seated NPC takes a seated hold, not a standing one lowered onto the seat
    const seeded = mood === "sit" ? SIT_HOLDS : POSE_HOLDS;
    const hold = picked ?? seeded[seed % seeded.length];
    const a = anim.current;
    // a far doll is a few pixels tall: pose its skeleton every third frame,
    // with the time it owes, instead of every frame (mixer, built pose and
    // fades are the doll's whole per-frame cost)
    let animDt = dt;
    if (!own && farParts.current) {
      const o = owed.current;
      o.dt += dt;
      if (++o.tick % 3 === 0) {
        animDt = o.dt;
        o.dt = 0;
      } else animDt = 0;
    } else owed.current.dt = 0;
    if (a && animDt > 0 && !frozen)
      updateAnimation(a, state, animDt, t, speed, moving, hold);
    const tm = capture ? 0 : state.clock.elapsedTime;
    updateExpressions(tm);
    updateShapeAndBlink(tm);
  });

  useFrame(() => {
    appearanceEdits.synchronize();
    applyArtBoneScales(boneEdits);
  });

  return (
    <group {...rest} ref={root} scale={[1, heightScale, 1]}>
      <primitive object={body.scene} />
      {boxing && (
        <BoxingGloves
          bones={body.bones}
          restInverse={body.restInverse}
          far={farParts}
        />
      )}
      <Jewelry
        piercings={piercings}
        anchors={body.anchors}
        bones={body.bones}
        restInverse={body.restInverse}
      />
      {own && (
        <NoseDrip
          bones={body.bones}
          restInverse={body.restInverse}
          male={body.key === "-m"}
        />
      )}
      {jewelryCode &&
        jewelrySets.map((set) => (
          <Suspense key={set.key} fallback={null}>
            <WornJewelry
              jewelry={set.jewelry}
              wear={jewelryWear}
              suffix={modelSuffix(look)}
              bones={body.bones}
              restInverse={body.restInverse}
              hairKey={hairAnchorKey(
                look.hairStyle,
                parts.hair,
                modelSuffix(look),
                !swim && Boolean(wearOf(look).hat),
              )}
              far={farParts}
              onMeshes={track(set.key)}
            />
          </Suspense>
        ))}
      <ScubaGear
        on={own && gearOn}
        anchors={body.anchors}
        bones={body.bones}
        restInverse={body.restInverse}
      />
      {/* the pylon's file (356 KB) is fetched only for a doll that wears one */}
      {LIMB_SPOTS.some((spot) => limbsOf(look)[spot.id] === "prosthetic") && (
        <Suspense fallback={pending}>
          <Prosthetics
            limbs={limbsOf(look)}
            bones={body.bones}
            restInverse={body.restInverse}
            shinHide={body.shinHide}
          />
        </Suspense>
      )}
      {gait.seated && (
        <Suspense fallback={pending}>
          <Wheelchair walk={capture ? undefined : walk} />
        </Suspense>
      )}
      {glasses.glasses !== "none" && (
        <Suspense fallback={pending}>
          <Glasses
            style={glasses.glasses}
            frameColor={glasses.frameColor}
            lens={glasses.lens}
            suffix={modelSuffix(look)}
            bones={body.bones}
            far={farParts}
            onMeshes={track("glasses")}
          />
        </Suspense>
      )}
      {isMeshLash(glasses.lashes) && (
        <Suspense fallback={pending}>
          <LashMesh
            style={glasses.lashes}
            color={lashTint(glasses.lashColor)}
            suffix={modelSuffix(look)}
            bones={body.bones}
            far={farParts}
            onMeshes={track("lashes")}
          />
        </Suspense>
      )}
      {showMask && (
        <Suspense fallback={null}>
          <FaceMask
            suffix={modelSuffix(look)}
            bones={body.bones}
            far={farParts}
          />
        </Suspense>
      )}
      <HearingAids
        shell={makeupOf(look).hearing}
        anchors={body.anchors}
        bones={body.bones}
        restInverse={body.restInverse}
      />
      {parts.hair && (
        <Suspense fallback={null}>
          <Part
            key={parts.hair}
            url={parts.hair}
            bones={body.bones}
            tint={{
              color: look.hairColor,
              kind: "hair",
              tieColor: look.tieColor,
            }}
            far={farParts}
            full={fullOwn}
            motion={clothMotion}
            onMeshes={track("hair")}
          />
        </Suspense>
      )}
      {parts.garments
        .filter(
          (garment) =>
            own ||
            garment.finish !== "cloth" ||
            editedGarments.has(garment.key),
        )
        .map((g) => {
          const part = {
            url: g.url,
            bones: body.bones,
            far: farParts,
            full: fullOwn,
            motion: clothMotion,
            onMeshes: track(g.key),
          };
          return (
            <Suspense key={g.url} fallback={null}>
              {g.finish === "fishnet" ? (
                <FishnetPart {...part} color={g.color} />
              ) : (
                <Part
                  {...part}
                  tint={{ color: g.color, kind: g.finish, fabric: g.fabric }}
                />
              )}
            </Suspense>
          );
        })}
      {!own && (
        <Suspense key={garmentUrls} fallback={null}>
          <Garments
            garments={opaqueGarments}
            shoeTuck={shod ? `in_${shod}` : undefined}
            bones={body.bones}
            far={farParts}
            track={track}
            motion={clothMotion}
          />
        </Suspense>
      )}
      {parts.shoes && (
        <Suspense fallback={null}>
          <Part
            key={parts.shoes}
            url={parts.shoes}
            bones={body.bones}
            tint={
              shoe === "platforms" || shoe === "boots"
                ? {
                    color:
                      look.outfit === "mini" ? "#f6e7ff" : look.outfitColor,
                    kind: "gloss",
                  }
                : { color: "#ffffff", kind: "keep" }
            }
            far={farParts}
            full={fullOwn}
            onMeshes={track("shoes")}
          />
        </Suspense>
      )}
    </group>
  );
}

// every doll needs the body, so start fetching it with the code
useGLTF.preload(`${MODELS}/body.glb`);
useGLTF.preload(`${MODELS}/body-lo.glb`);

/** Starts fetching a look's hair, garments and shoes before any doll mounts:
 * the player's own parts download alongside the body instead of after it. */
export function preloadLook(look: Look, swim: SwimLook | null = null) {
  const parts = partsFor(look, swim);
  // the player's own doll wears the full parts only (Part's `full`)
  for (const url of [
    parts.hair,
    ...parts.garments.map((g) => g.url),
    parts.shoes,
  ])
    if (url) useGLTF.preload(url);
}
