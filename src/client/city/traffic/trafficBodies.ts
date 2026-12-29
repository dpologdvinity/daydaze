// Instanced traffic made of the downloaded car bodies: one InstancedMesh per
// body and level of detail (near, and a -lo twin for distance; `carFarAt` in
// game/city/lod.ts picks), every body's buckets merged into a single draw. The paint takes each
// car's own color from the instance color; lamps glow at night. The wheels are
// not in the bodies: one shared wheel (the sedan's) is instanced four times a
// car, near and distance twin each, sized to the car's tire and turned by the
// distance it has rolled and, at the front, its steering.
import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { lampGain } from "../../../game/city/weather/daylight.ts";
import {
  BODY_KEYS,
  bodyUrl,
  type BodyKey,
} from "../../../game/driving/bodies.ts";
import { BODY_WHEELS } from "../../../game/driving/wheels.ts";
import { createCarGlow } from "./carGlow.ts";
import { setCarLampGlow } from "./carLamps.ts";
import { bodyGeometry, mergedBody } from "./carBodies.ts";
import { useDaylight } from "../weather/daylight.ts";
import { PAD_LIFT, contactPads } from "../contactPads.ts";
import { useGraphics } from "../../world/quality.ts";
import { WHEELS_PER_CAR, wheelMatrix } from "./wheelPlacement.ts";

// Every body's near and `-lo` model URL, in BODY_KEYS order (near first).
const URLS = BODY_KEYS.flatMap((key) =>
  [false, true].map((lo) => bodyUrl(key, lo)),
);

/**
 * The shared traffic material: vertex colors, with the instance color applied
 * only to vertices marked `aPart` = paint, and lamp vertices lifted into
 * emissive by `lamp` (raise it at night).
 */
function trafficMaterial(lamp: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.15,
    emissive: "#1a2030",
    emissiveIntensity: 0.5,
  });
  m.customProgramCacheKey = () => "traffic-body-v2";
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLamp = lamp;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aPart;\nattribute float aLit;\nvarying float vPart;\nvarying float vLit;",
      )
      .replace(
        "#include <color_vertex>",
        THREE.ShaderChunk.color_vertex.replace(
          "vColor.rgb *= instanceColor.rgb;",
          "vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, step( 0.5, aPart ) * step( aPart, 1.5 ) );",
        ) + "\nvPart = aPart;\nvLit = aLit;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying float vPart;\nvarying float vLit;\nuniform float uLamp;",
      )
      .replace(
        "#include <roughnessmap_fragment>",
        [
          "#include <roughnessmap_fragment>",
          "float partPaint = step(0.5, vPart) * step(vPart, 1.5);",
          "float partLight = step(1.5, vPart) * step(vPart, 2.5);",
          "float partGlass = step(2.5, vPart);",
          "roughnessFactor = mix(roughnessFactor, 0.32, partPaint);",
          "roughnessFactor = mix(roughnessFactor, 0.5, partLight);",
          "roughnessFactor = mix(roughnessFactor, 0.08, partGlass);",
        ].join("\n"),
      )
      .replace(
        "#include <metalnessmap_fragment>",
        [
          "#include <metalnessmap_fragment>",
          "metalnessFactor = mix(metalnessFactor, 0.45, partPaint);",
          "metalnessFactor = mix(metalnessFactor, 0.42, partGlass);",
        ].join("\n"),
      )
      .replace(
        "#include <emissivemap_fragment>",
        // the hue squared: at a high gain a plain hue washes pink, a squared one stays red
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vColor.rgb * partLight * uLamp * vLit;",
      );
  };
  return m;
}

/** The road's surface height in meters (plan.ts: center 0.02, 0.04 thick). */
const ROAD_TOP = 0.04;
/** A pad reaches this far (meters) past a body's wheels, front and back. */
const PAD_LENGTH = 2.4;
/** And this far past the tires, either side. */
const PAD_WIDTH = 1;
// Scratch objects for the contact pad (one flat shadow blob per car).
const pad = new THREE.Matrix4();
const padSize = new THREE.Vector3();

/** The body whose wheel every car borrows. */
const WHEEL_BODY: BodyKey = "sedan";

// Scratch objects for `put`, reused so the frame loop allocates nothing.
const matrix = new THREE.Matrix4();
const wheel = new THREE.Matrix4();
const place = new THREE.Vector3();
const turn = new THREE.Quaternion();
const unit = new THREE.Vector3(1, 1, 1);
const up = new THREE.Vector3(0, 1, 0);
// the bodies point down +z, the traffic simulation's yaw points +x
const NOSE = Math.PI / 2;
const white = new THREE.Color(1, 1, 1);

/** The instanced traffic layer: mount `all`, then each frame reset, put every car, flush. */
export type TrafficBodies = {
  /** Every mesh, to mount in the scene. */
  all: THREE.InstancedMesh[];
  /** Clears the counts at the start of a frame. */
  reset: () => void;
  /**
   * Adds one vehicle; returns false if it did not fit (never drawn). `travel`
   * is the meters it has rolled (its wheels turn by it), `steer` the angle of
   * its front wheels, `lit` whether its lamps throw a night glow (carGlow.ts);
   * a parked car passes none.
   */
  put: (
    body: BodyKey,
    color: THREE.Color,
    x: number,
    z: number,
    yaw: number,
    far: boolean,
    travel?: number,
    steer?: number,
    lit?: boolean,
  ) => boolean;
  /** Uploads the frame's matrices and colors, hides unused meshes. */
  flush: () => void;
};

/**
 * Builds the instanced bodies, shared wheels, contact pads and lamp glow for
 * `capacity` vehicles of each body at most, and keeps their night look in step
 * with the hour. Suspends while the car models download.
 */
export function useTrafficBodies(capacity: number): TrafficBodies {
  const gltfs = useGLTF(URLS);
  const day = useDaylight();
  // the pads show where the occlusion pass is off; flush reads it each frame
  const padded = useRef(true);
  const { ao } = useGraphics();
  const lamp = useMemo(() => ({ value: 0.5 }), []);
  const built = useMemo(() => {
    const material = trafficMaterial(lamp);
    const meshes = new Map<string, THREE.InstancedMesh>();
    BODY_KEYS.forEach((key, k) => {
      [false, true].forEach((lo, l) => {
        const gltf = gltfs[k * 2 + l];
        if (!gltf) throw new Error(`car body not loaded: ${key}`);
        const mesh = new THREE.InstancedMesh(
          mergedBody(bodyGeometry(gltf.scene)),
          material,
          capacity,
        );
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        // whether this car's lamps are on (a parked car's are not)
        mesh.geometry.setAttribute(
          "aLit",
          new THREE.InstancedBufferAttribute(
            new Float32Array(capacity),
            1,
          ).setUsage(THREE.DynamicDrawUsage),
        );
        // the color buffer exists up front, so the shader compiles with it
        mesh.setColorAt(0, white);
        mesh.count = 0;
        mesh.visible = false;
        meshes.set(`${key}${lo ? "-lo" : ""}`, mesh);
      });
    });
    // one wheel for every car: the sedan's, which every body's wheels are
    // sized from; instanced at four a car
    const wheels = [false, true].map((lo) => {
      const gltf = gltfs[BODY_KEYS.indexOf(WHEEL_BODY) * 2 + (lo ? 1 : 0)];
      if (!gltf) throw new Error("wheel body not loaded");
      const { tyre, rim } = bodyGeometry(gltf.scene);
      const mesh = new THREE.InstancedMesh(
        mergedBody({ ...(tyre && { tyre }), ...(rim && { rim }) }),
        material,
        capacity * WHEELS_PER_CAR,
      );
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, white);
      mesh.count = 0;
      mesh.visible = false;
      return mesh;
    });
    const { mesh: pads, material: padMaterial } = contactPads(capacity);
    return {
      material,
      meshes,
      wheels,
      pads,
      padMaterial,
      glow: createCarGlow(capacity),
    };
  }, [gltfs, capacity, lamp]);
  // the meshes with a body's own material: counted, flushed and hidden together
  const solid = useMemo(
    () => [...built.meshes.values(), ...built.wheels],
    [built],
  );
  const all = useMemo(
    () => [...solid, built.pads, ...built.glow.meshes],
    [solid, built],
  );
  useEffect(() => {
    // also here, as parked cars flush only when she moves: a menu switch shows at once
    padded.current = !ao;
    built.pads.visible = !ao && built.pads.count > 0;
  }, [ao, built]);
  useEffect(() => {
    lamp.value = lampGain(day.neon);
    setCarLampGlow(day.neon);
    built.glow.night.value = day.neon;
  }, [lamp, built, day.neon]);
  useEffect(
    () => () => {
      for (const mesh of all) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
      built.material.dispose();
      built.padMaterial.map?.dispose();
      built.padMaterial.dispose();
      for (const mesh of built.glow.meshes)
        [mesh.material].flat().forEach((m) => m.dispose());
    },
    [all, built],
  );
  return useMemo(
    () => ({
      all,
      reset() {
        for (const mesh of solid) mesh.count = 0;
        built.pads.count = 0;
        built.glow.reset();
      },
      put(body, color, x, z, yaw, far, travel = 0, steer = 0, lit = false) {
        const mesh = built.meshes.get(`${body}${far ? "-lo" : ""}`);
        const wheels = built.wheels[far ? 1 : 0];
        if (
          !mesh ||
          mesh.count >= capacity ||
          wheels.count + WHEELS_PER_CAR > capacity * WHEELS_PER_CAR
        )
          return false;
        matrix.compose(
          place.set(x, 0, z),
          turn.setFromAxisAngle(up, yaw + NOSE),
          unit,
        );
        mesh.setMatrixAt(mesh.count, matrix);
        mesh.setColorAt(mesh.count, color);
        const on = mesh.geometry.getAttribute("aLit");
        if (on instanceof THREE.InstancedBufferAttribute)
          on.setX(mesh.count, lit ? 1 : 0);
        mesh.count++;
        const layout = BODY_WHEELS[body];
        if (built.pads.count < capacity)
          built.pads.setMatrixAt(
            built.pads.count++,
            pad.compose(
              place.set(x, ROAD_TOP + PAD_LIFT, z),
              turn,
              padSize.set(
                2 * Math.max(layout.frontX, layout.rearX) + PAD_WIDTH,
                1,
                layout.frontZ - layout.rearZ + PAD_LENGTH,
              ),
            ),
          );
        // the wheels, sized from the shared wheel to this body's tire
        const size = layout.radius / BODY_WHEELS[WHEEL_BODY].radius;
        for (let i = 0; i < WHEELS_PER_CAR; i++) {
          wheelMatrix(wheel, layout, i, travel, steer, size);
          wheels.setMatrixAt(wheels.count++, wheel.premultiply(matrix));
        }
        if (lit) built.glow.add(body, matrix);
        return true;
      },
      flush() {
        built.glow.flush();
        built.pads.visible = padded.current && built.pads.count > 0;
        built.pads.instanceMatrix.needsUpdate = true;
        for (const mesh of solid) {
          mesh.visible = mesh.count > 0;
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
          const on = mesh.geometry.getAttribute("aLit");
          if (on instanceof THREE.InstancedBufferAttribute)
            on.needsUpdate = true;
        }
      },
    }),
    [all, solid, built, capacity],
  );
}
