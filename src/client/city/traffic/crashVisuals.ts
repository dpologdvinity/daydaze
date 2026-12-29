// Instanced car scuffs, loose bumpers, smoke and amber hazard lamps, drawn on
// top of traffic and parked cars by the damage they have taken
// (game/driving/crash.ts `damageStage`: 0 none to 3 smoking). Three instanced
// meshes serve every car in view; Traffic and the player car call `reset`,
// `put` per car and `flush` each frame.
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { damageStage } from "../../../game/driving/crash.ts";

const matrix = new Matrix4();
const position = new Vector3();
const scale = new Vector3();
const rotation = new Quaternion();
const up = new Vector3(0, 1, 0);

// Adds one box or puff in a car's frame: `side` meters to its right, `height`
// above the road, `along` meters forward, sized sx/sy/sz and turned `angle`
// off the car's `yaw` (with `sin` and `cos` of `yaw` passed in so they are
// computed once per car).
function putPart(
  mesh: InstancedMesh,
  x: number,
  z: number,
  yaw: number,
  sin: number,
  cos: number,
  side: number,
  height: number,
  along: number,
  sx: number,
  sy: number,
  sz: number,
  angle: number,
) {
  position.set(
    x + cos * side + sin * along,
    height,
    z - sin * side + cos * along,
  );
  rotation.setFromAxisAngle(up, yaw + angle);
  matrix.compose(position, rotation, scale.set(sx, sy, sz));
  mesh.setMatrixAt(mesh.count++, matrix);
}

// Builds the three meshes (panels, hazard lights, smoke) with room for `cars`
// cars: up to 3 panels, 4 lights and 4 smoke puffs each.
function createCrashVisuals(cars: number) {
  const box = new BoxGeometry();
  const cloud = new IcosahedronGeometry(1, 0);
  const panels = new InstancedMesh(
    box,
    new MeshStandardMaterial({ color: "#303037", roughness: 0.86 }),
    cars * 3,
  );
  const lights = new InstancedMesh(
    box,
    new MeshBasicMaterial({ color: "#ffaa24", toneMapped: false }),
    cars * 4,
  );
  const smoke = new InstancedMesh(
    cloud,
    new MeshBasicMaterial({
      color: "#98969c",
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
    cars * 4,
  );
  const meshes = [panels, lights, smoke];
  for (const mesh of meshes) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.count = 0;
    // Effect overlays should never intercept clicks meant for the car.
    mesh.raycast = () => {};
  }
  return {
    meshes,
    reset() {
      for (const mesh of meshes) mesh.count = 0;
    },
    put(
      x: number,
      z: number,
      yaw: number,
      halfLength: number,
      halfWidth: number,
      damage: number,
      flash: boolean,
      time: number,
    ) {
      // `damage` picks scuffs, a hanging bumper or smoke; `flash` adds the amber
      // hazard lamps at the four corners; `time` animates the smoke.
      const stage = damageStage(damage);
      if (!stage && !flash) return;
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      if (stage >= 1) {
        putPart(
          panels,
          x,
          z,
          yaw,
          sin,
          cos,
          0.3 * halfWidth,
          0.52,
          halfLength - 0.07,
          0.4,
          0.038,
          0.04,
          0.17,
        );
        putPart(
          panels,
          x,
          z,
          yaw,
          sin,
          cos,
          0.44 * halfWidth,
          0.46,
          halfLength - 0.065,
          0.3,
          0.035,
          0.05,
          -0.2,
        );
      }
      if (stage >= 2)
        putPart(
          panels,
          x,
          z,
          yaw,
          sin,
          cos,
          -0.32 * halfWidth,
          0.28,
          halfLength - 0.06,
          halfWidth * 1.35,
          0.16,
          0.17,
          -0.13,
        );
      if (stage === 3) {
        for (let i = 0; i < 4; i++) {
          const age = (time * 0.7 + i * 0.25) % 1;
          const size = 0.13 + age * 0.32;
          putPart(
            smoke,
            x,
            z,
            yaw,
            sin,
            cos,
            Math.sin(i + time) * age * 0.25,
            0.95 + age * 1.75,
            halfLength * 0.62 - age * 0.5,
            size,
            size * 1.16,
            size,
            i + age,
          );
        }
      }
      if (flash) {
        for (let i = 0; i < 4; i++) {
          putPart(
            lights,
            x,
            z,
            yaw,
            sin,
            cos,
            (i % 2 ? -0.82 : 0.82) * halfWidth,
            0.66,
            (i < 2 ? 1 : -1) * (halfLength - 0.03),
            0.22,
            0.13,
            0.12,
            0,
          );
        }
      }
    },
    flush() {
      for (const mesh of meshes)
        if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.dispose();
        mesh.material.dispose();
      }
      box.dispose();
      cloud.dispose();
    },
  };
}

/** The crash visuals for up to `cars` cars, disposed on unmount. */
export function useCrashVisuals(cars: number) {
  const visuals = useMemo(() => createCrashVisuals(cars), [cars]);
  useEffect(() => () => visuals.dispose(), [visuals]);
  return visuals;
}
