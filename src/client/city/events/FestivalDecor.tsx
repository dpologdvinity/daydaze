// Streamed decorative festival fixtures for city sites and room-local sites.
// Calendar/preview gating precedes allocation. Instances and sign resources
// are owned by a mounted layer; the shared audio bus is driven elsewhere.
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { activeTier } from "../../../game/core/age.ts";
import type { RoomId } from "../../../game/core/roomTypes.ts";
import {
  FESTIVAL_SITES,
  festivalDecor,
  festivalSound,
  visibleFestivalSites,
  type FestivalSite,
  type DecorClock,
  type FixtureDetail,
} from "../../../game/events/festivals/decor.ts";
import { buildFestivalMeshes } from "./festivalMeshes.ts";
import { useReducedMotion } from "../../motion.ts";
import { useDetail } from "../../world/quality.ts";
import { disposeInstanced } from "../dispose.ts";
import { useNeighborhood } from "../here.ts";
import { cityFurniture } from "../street/cityFurnitureState.ts";
import { useCityDateSnapshot } from "../weather/season.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { cityFestivalAudio, roomFestivalAudio } from "./festivalAudio.ts";

/** A readable, two-sided ornamental sign, with its own disposable texture. */
function FestivalSign({ site, text }: { site: FestivalSite; text: string }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 112;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#291321";
    context.fillRect(0, 0, 512, 112);
    context.strokeStyle = site.palette[1];
    context.lineWidth = 7;
    context.strokeRect(7, 7, 498, 98);
    context.fillStyle = site.palette[2];
    context.font = "bold 46px Georgia, serif";
    context.textBaseline = "middle";
    context.textAlign = "center";
    context.fillText(text, 256, 57, 472);
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    return result;
  }, [site, text]);
  useEffect(() => () => texture?.dispose(), [texture]);
  if (!texture) return null;
  return (
    <mesh position={site.kit === "stall" ? [0, 0.24, 1.02] : [0, -0.89, 0]}>
      <planeGeometry args={[Math.min(site.width, 2.8), 0.61]} />
      <meshBasicMaterial
        map={texture}
        side={THREE.DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}

function Fixture({
  site,
  detail,
}: {
  site: FestivalSite;
  detail: FixtureDetail;
}) {
  const meshes = useMemo(
    () => buildFestivalMeshes(site, detail),
    [site, detail],
  );
  const reduced = useReducedMotion();
  const elapsed = useRef(0);
  const glow = useMemo(
    () =>
      meshes.flatMap((mesh) =>
        mesh.material instanceof THREE.MeshBasicMaterial ? [mesh.material] : [],
      ),
    [meshes],
  );
  useEffect(() => () => disposeInstanced(meshes, true), [meshes]);
  useFrame((_, delta) => {
    // Reduced motion keeps the lanterns steadily lit; all values are reused.
    elapsed.current += delta;
    const level =
      reduced || site.effect !== "shimmer"
        ? 1
        : 0.92 + 0.08 * Math.sin(elapsed.current * 0.85);
    for (const material of glow) material.color.setScalar(level);
  });
  return (
    <group
      name={`festival-site-${site.id}`}
      position={[...site.at]}
      rotation-y={site.yaw}
    >
      {meshes.map((mesh) => (
        <primitive key={mesh.name} object={mesh} dispose={null} />
      ))}
      {site.sign && <FestivalSign site={site} text={site.sign} />}
    </group>
  );
}

/** Mounted by CityScene independently of ordinary street event scenery. A
 * local preview can supply an explicitly marked snapshot for the same mount. */
export function FestivalCityDecor({
  snapshot,
}: { snapshot?: DecorClock } = {}) {
  const sharedClock = useCityDateSnapshot();
  const clock = snapshot ?? sharedClock;
  const detail = useDetail();
  const neighborhood = useNeighborhood();
  const { at, overview } = cityFurniture.use();
  const location = { kind: "neighborhood", neighborhood } as const;
  const tier = activeTier();
  const winners = useMemo(
    () => festivalDecor(clock, tier, { kind: "neighborhood", neighborhood }),
    [clock, neighborhood, tier],
  );
  const sites = overview
    ? []
    : visibleFestivalSites(winners, location, detail, at);
  const sound = overview ? undefined : festivalSound(winners, location, at);
  useEffect(() => {
    cityFestivalAudio.set({ sound });
    return () => cityFestivalAudio.set({ sound: undefined });
  }, [sound]);
  return <FestivalFixtures sites={sites} detail={detail} />;
}

/** Render an already resolved group of sites; the caller owns eligibility. */
export function FestivalFixtures({
  sites,
  detail,
}: {
  sites: readonly FestivalSite[];
  detail: FixtureDetail;
}) {
  return (
    <>
      {sites.map((site) => (
        <Fixture key={site.id} site={site} detail={detail} />
      ))}
    </>
  );
}

function RoomFixtures({
  room,
  player,
  snapshot,
}: {
  room: RoomId;
  player?: Player | undefined;
  snapshot?: DecorClock | undefined;
}) {
  // Standalone outdoor venues use their own player position. Only movement
  // between coarse streaming cells causes a render, never every frame.
  const sample = useRef({
    x: player?.pos.x ?? 0,
    z: player?.pos.z ?? 0,
    revision: 0,
  });
  const [, setRevision] = useState(0);
  useFrame(() => {
    if (!player) return;
    const current = sample.current;
    if (Math.hypot(player.pos.x - current.x, player.pos.z - current.z) < 8)
      return;
    current.x = player.pos.x;
    current.z = player.pos.z;
    setRevision(++current.revision);
  });
  const at = player
    ? ([sample.current.x, sample.current.z] as const)
    : undefined;
  const sharedClock = useCityDateSnapshot();
  const clock = snapshot ?? sharedClock;
  const detail = useDetail();
  const location = { kind: "room", room } as const;
  const tier = activeTier();
  const winners = useMemo(
    () => festivalDecor(clock, tier, { kind: "room", room }),
    [clock, room, tier],
  );
  const sound = festivalSound(winners, location, at);
  useEffect(() => {
    if (!player) return;
    roomFestivalAudio.set({ room, sound });
    return () => roomFestivalAudio.set({ room: null, sound: undefined });
  }, [player, room, sound]);
  return (
    <FestivalFixtures
      sites={visibleFestivalSites(winners, location, detail, at)}
      detail={detail}
    />
  );
}

/** No clock subscription or graphics allocation in rooms without a site.
 * The caller provides the established world/streamed room transform. */
export function FestivalRoomDecor({
  room,
  player,
  snapshot,
}: {
  room: RoomId;
  player?: Player | undefined;
  snapshot?: DecorClock | undefined;
}) {
  return FESTIVAL_SITES.some(
    (site) => site.location.kind === "room" && site.location.room === room,
  ) ? (
    <RoomFixtures key={room} room={room} player={player} snapshot={snapshot} />
  ) : null;
}
