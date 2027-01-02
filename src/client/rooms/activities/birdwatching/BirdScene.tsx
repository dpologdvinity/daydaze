// Authored, low-poly bird silhouettes at the field journal's exact perches.
// Every bird is a single vertex-colored mesh, with no lights or frame allocations.
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useReducedMotion } from "../../../motion.ts";
import * as THREE from "three";
import { geometryFor } from "./birdGeometry.ts";
import {
  BIRDS,
  birdAvailable,
  type Bird,
  type BirdSite,
} from "../../../../game/hobbies/birdwatching.ts";
import { useCityWeather, useCityHour } from "../../../city/weather/daylight.ts";
import { useInPark } from "../../../city/here.ts";
import type { RoomId } from "../../../../game/core/roomTypes.ts";

const plumage = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.83,
});
function PerchedBird({ bird }: { bird: Bird }) {
  const mesh = useRef<THREE.Mesh>(null);
  const calm = useReducedMotion();
  const geometry = useMemo(() => geometryFor(bird), [bird]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  // Small idle movements preserve the fixed photographic perch: songbirds peck,
  // water birds bob, and the owl slowly swivels.
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const t = calm ? 0 : clock.elapsedTime;
    mesh.current.rotation.y = 0.8 + Math.sin(t * 0.7) * 0.25;
    mesh.current.rotation.x =
      Math.sin(t * (bird.form === "woodpecker" ? 5 : 1.6)) *
      (bird.form === "owl" ? 0.03 : 0.09);
    mesh.current.position.y = bird.height + Math.sin(t * 1.2) * 0.024;
  });
  return (
    <mesh
      ref={mesh}
      name={`field-bird-${bird.id}`}
      geometry={geometry}
      material={plumage}
      position={[bird.at[0], bird.height, bird.at[1]]}
      scale={bird.size}
      rotation={[0, 0.8, 0]}
    />
  );
}

/** Only active birds in the current outdoor site mount; the park mounts locally. */
export function BirdScene({ room }: { room: RoomId }) {
  const inPark = useInPark();
  const hour = useCityHour();
  const weather = useCityWeather();
  const rain = weather.kind === "snow" ? 0 : weather.rain;
  const site: BirdSite | null =
    room === "forest" || room === "zoo"
      ? room
      : room === "city" && inPark
        ? "park"
        : null;
  return site ? (
    <group>
      {BIRDS.filter(
        (bird) => bird.site === site && birdAvailable(bird, hour, rain),
      ).map((bird) => (
        <PerchedBird key={bird.id} bird={bird} />
      ))}
    </group>
  ) : null;
}
