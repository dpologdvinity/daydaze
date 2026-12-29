// The Speedway's car, part of `activities/speedway`, built from the roster's
// body, wheels and mods, with materials shared between cars that wear the
// same mod. Road cars wear a downloaded body (`BodyCar`); karts, bumper cars
// and the like use a procedural shell from `carModels.ts` (`ProceduralCar`).
// Used by the race scene, the paddock lineup and the garage preview. Cars face
// +z (yaw 0), matching the physics heading.
import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo, type Ref } from "react";
import {
  AdditiveBlending,
  Color,
  ConeGeometry,
  DoubleSide,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Group,
  type Material,
  type Texture,
} from "three";
import {
  RIMS,
  TINTS,
  UNDERGLOWS,
  WRAPS,
  type CarMods,
} from "../../../../game/city/traffic/drive.ts";
import type { CarSpec } from "../../../../game/driving/car.ts";
import {
  BODY_LENGTH,
  bodyOfCar,
  bodyUrl,
  type BodyKey,
} from "../../../../game/driving/bodies.ts";
import { bodyGeometry } from "../../../city/traffic/carBodies.ts";
import { CAR_LAMP } from "../../../city/traffic/carLamps.ts";
import { CarWheels } from "./CarWheels.tsx";
import { canvasTex, hdr } from "../../shared/materials.ts";
import { carParts, GLASS, LIGHT, RIM, TRIM, TYRE } from "./carModels.ts";

// Materials shared by every car wearing the same mod, made on first use and
// kept for the life of the page (never disposed), keyed by mod.
const made = new Map<string, Material>();
function shared(key: string, make: () => Material): Material {
  let m = made.get(key);
  if (!m) made.set(key, (m = make()));
  return m;
}

/** The shared radial-falloff texture for underglow, made on first use. */
let glowMap: Texture | null = null;
/** A soft round falloff, so the glow pools rather than shows a rectangle. */
function getGlowMap(): Texture {
  glowMap ??= canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.6, "rgba(255,255,255,0.8)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  return glowMap;
}

/** The rim material for a rim-style id: the default rim for none or the first style, else a shared tinted clone. */
function rimMaterial(id: string | undefined) {
  const rim = RIMS.find((r) => r.id === id);
  if (!rim || rim === RIMS[0]) return RIM;
  return shared(`rim:${rim.id}`, () => {
    const m = RIM.clone();
    m.color.set(rim.color);
    return m;
  });
}

/** The window glass for a tint id: the stock glass at shade 0 or none, else a shared darker one. */
function glassMaterial(id: string | undefined) {
  const tint = TINTS.find((t) => t.id === id);
  if (!tint || tint.shade === 0) return GLASS;
  return shared(
    `tint:${tint.id}`,
    () =>
      new MeshStandardMaterial({
        color: GLASS.color.clone().multiplyScalar(1 - tint.shade),
        roughness: 0.05,
        metalness: 0.75,
      }),
  );
}

// GLSL expressions for how much of the wrap color shows at a body point `p`
// (the mesh's own object-space position, in the body model's units before the
// car is scaled to its spec length): twin stripes either side of the center
// line, a checker on a quarter-unit grid, or the lower body (below 0.6) in the
// second tone. Wraps with no entry here are left unpainted.
const WRAP_MASK: Record<string, string> = {
  stripes: "step(0.07, abs(p.x)) * step(abs(p.x), 0.2)",
  "black-stripes": "step(0.07, abs(p.x)) * step(abs(p.x), 0.2)",
  checker: "mod(floor(p.x * 4.0) + floor(p.z * 4.0), 2.0)",
  "two-tone": "step(p.y, 0.6)",
};

/**
 * Paints a vinyl wrap over the lacquer by pattern, so it needs no UVs: patches
 * the material's shader to mix the wrap color in by `WRAP_MASK`. Does nothing
 * for no wrap, a wrap without a color, or one with no mask. The program cache
 * key names the wrap so each pattern compiles once.
 */
function wrapPaint(m: MeshPhysicalMaterial, id: string | undefined) {
  const wrap = WRAPS.find((w) => w.id === id);
  const mask = wrap && WRAP_MASK[wrap.id];
  if (!wrap?.color || !mask) return;
  const color = new Color(wrap.color);
  m.customProgramCacheKey = () => `wrap:${wrap.id}`;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.wrapColor = { value: color };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWrap;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvWrap = position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWrap;\nuniform vec3 wrapColor;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>\n{ vec3 p = vWrap; diffuseColor.rgb = mix(diffuseColor.rgb, wrapColor, ${mask}); }`,
      );
  };
}

/** A soft glowing pool under the car (a shared additive material), or null for no underglow. */
function glowMaterial(id: string | undefined) {
  const glow = UNDERGLOWS.find((g) => g.id === id);
  if (!glow?.color) return null;
  const color = glow.color;
  return shared(
    `glow:${glow.id}`,
    () =>
      new MeshBasicMaterial({
        color: hdr(color, 2.5),
        map: getGlowMap(),
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
  );
}

// Headlight beams: a soft additive cone from each lamp, no real light. One
// shared 8 m long cone and material for every car, made on first use.
let beamMade: { geometry: ConeGeometry; material: MeshBasicMaterial } | null =
  null;
function beam() {
  beamMade ??= {
    geometry: new ConeGeometry(1.3, 8, 16, 1, true),
    material: new MeshBasicMaterial({
      color: hdr("#fff2c4", 0.35),
      transparent: true,
      opacity: 0.18,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    }),
  };
  return beamMade;
}

/** Bumpers, grille and mirrors of a downloaded body: their colors are in the mesh (vertex colors). */
const ROAD_TRIM = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.55,
  metalness: 0.2,
});

/** What every car body takes: its roster spec, paint color, mods and lights. */
type CarProps = {
  spec: CarSpec;
  color: string;
  mods?: CarMods | undefined;
  /** Headlights on: beams on the road ahead. */
  beams?: boolean | undefined;
  ref?: Ref<Group>;
};

/**
 * Clearcoat lacquer on the paint, the only per-car material. A downloaded body
 * carries a gray shade per vertex (a second tone), so it asks for vertex colors.
 */
function usePaint(color: string, mods: CarMods | undefined, shaded: boolean) {
  const paint = useMemo(() => {
    const m = new MeshPhysicalMaterial({
      color,
      vertexColors: shaded,
      roughness: 0.38,
      metalness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });
    wrapPaint(m, mods?.wrap);
    return m;
  }, [color, mods?.wrap, shaded]);
  useEffect(() => () => paint.dispose(), [paint]);
  return paint;
}

/**
 * Underglow pool and headlight beams, the same on every body: a pool plane
 * 2.2 x 1.4 of the car's width and length just above the road, and (when
 * `beams`) a cone from each lamp, 0.3 of the width either side of center, 4 m
 * ahead of the nose.
 */
function Extras({
  spec,
  mods,
  beams,
}: {
  spec: CarSpec;
  mods?: CarMods | undefined;
  beams: boolean;
}) {
  const glow = glowMaterial(mods?.glow);
  return (
    <>
      {glow && (
        <mesh material={glow} position-y={0.12} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[spec.width * 2.2, spec.length * 1.4]} />
        </mesh>
      )}
      {beams &&
        [-1, 1].map((side) => (
          <mesh
            key={side}
            geometry={beam().geometry}
            material={beam().material}
            position={[side * spec.width * 0.3, 0.55, spec.length / 2 + 4]}
            // the apex at the lamp, opening toward the road ahead (+z)
            rotation-x={-Math.PI / 2}
          />
        ))}
    </>
  );
}

/**
 * A road car: a downloaded Quaternius body (public/models/cars/, see
 * src/game/driving/bodies.ts) scaled to the spec's length, its paint,
 * windows and rims taking the car's color, tint and rim style, and the wrap
 * painted over the lacquer. The wheels roll and steer (CarWheels), the lamps
 * glow at night in the city (carLamps.ts). Nose points down +z. Starts hidden.
 */
function BodyCar({
  spec,
  body,
  color,
  mods,
  beams = false,
  ref,
}: CarProps & { body: BodyKey }) {
  const gltf = useGLTF(bodyUrl(body));
  const parts = bodyGeometry(gltf.scene);
  const paint = usePaint(color, mods, true);
  const scale = spec.length / BODY_LENGTH[body];
  return (
    <group ref={ref ?? null} visible={false}>
      <group scale={scale}>
        {parts.paint && <mesh geometry={parts.paint} material={paint} />}
        {parts.glass && (
          <mesh geometry={parts.glass} material={glassMaterial(mods?.tint)} />
        )}
        {parts.trim && <mesh geometry={parts.trim} material={ROAD_TRIM} />}
        <CarWheels
          body={body}
          tyre={parts.tyre}
          rim={parts.rim}
          tyreMaterial={TYRE}
          rimMaterial={rimMaterial(mods?.rims)}
        />
        {parts.light && <mesh geometry={parts.light} material={CAR_LAMP} />}
      </group>
      <Extras spec={spec} mods={mods} beams={beams} />
    </group>
  );
}

/**
 * A car: road cars wear a downloaded body; karts and bumper cars keep their
 * procedural low-poly shells (`carModels.ts`). The Neon Oval's stock car is
 * not drawn here but by `StockCarMesh`. Nose points down +z, so yaw matches
 * the physics. Starts hidden: the owner shows it through `ref`.
 */
export function CarMesh(props: CarProps) {
  const body = bodyOfCar(props.spec.id);
  return body ? (
    <BodyCar {...props} body={body} />
  ) : (
    <ProceduralCar {...props} />
  );
}

/**
 * A low-poly procedural car in its class's silhouette: painted shell, glass,
 * trim, tires, rims and lamps. Each model is a handful of merged meshes, so a
 * car costs about six draw calls.
 */
function ProceduralCar({ spec, color, mods, beams = false, ref }: CarProps) {
  const parts = carParts(spec);
  const paint = usePaint(color, mods, false);
  return (
    <group ref={ref ?? null} visible={false}>
      {parts.paint && <mesh geometry={parts.paint} material={paint} />}
      {parts.glass && (
        <mesh geometry={parts.glass} material={glassMaterial(mods?.tint)} />
      )}
      {parts.trim && <mesh geometry={parts.trim} material={TRIM} />}
      {parts.tyre && <mesh geometry={parts.tyre} material={TYRE} />}
      {parts.rim && (
        <mesh geometry={parts.rim} material={rimMaterial(mods?.rims)} />
      )}
      {parts.light && <mesh geometry={parts.light} material={LIGHT} />}
      <Extras spec={spec} mods={mods} beams={beams} />
    </group>
  );
}
