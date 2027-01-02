// Camera framing and orbit controls, including the city's arrival composition.
// World.tsx mounts CameraRig; the zoom, portrait and follow-shot math is pure and
// lives in src/game/core/cameraZoom.ts.
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import {
  KEY_ZOOM_STEP,
  MIN_ZOOM,
  ZOOM_STEP,
  faceHeightOf,
  focusHeight,
  followCameraShot,
  keyZoomNotches,
  portraitFov,
  portraitTarget,
  pullInside,
  portraitAmount,
  roomInside,
  swingToFront,
  zoomAbout,
  type Vec3,
} from "../../game/core/cameraZoom.ts";
import { CITY_SPAWN } from "../../game/city/layout.ts";
import {
  WALK_INS,
  cameraClearance,
} from "../../game/city/buildings/walkIns.ts";
import { arrivalShot } from "./arrivalShot.ts";
import { nightView } from "../../game/venues/nightlife/nightLook.ts";
import { ROOMS, type RoomId } from "../../game/rooms.ts";
import { useNight } from "../rooms/nightlife/useNight.ts";
import { useReducedMotion } from "../motion.ts";
import { cameraHold } from "./cameraHold.ts";
import { driving } from "./driving.ts";
import { liveRush } from "../effects/rush.ts";
import { getCamOverride, subscribeCamOverride } from "./camOverride.ts";
import type { Player } from "./PlayerController.tsx";
import { readFlags } from "../flags.ts";
import type { View } from "./view.ts";
export type { View } from "./view.ts";

/** The camera buttons, in order. The `detail` view is left out: it is only
 * reachable with `?view=detail`, for close-up screenshots. */
export const VIEWS: readonly { id: View; label: string }[] = [
  { id: "room", label: "Room" },
  { id: "full", label: "Full look" },
  { id: "face", label: "Face" },
];

// The wide shot of each room: where the camera sits (`eye`) and what it looks
// at (`look`), in meters in the room's own coordinates. Comments say what the
// shot frames.
const ROOM_SHOTS: Record<RoomId, { eye: THREE.Vector3; look: THREE.Vector3 }> =
  {
    "velvet-room": {
      eye: new THREE.Vector3(6.4, 5.4, 10),
      look: new THREE.Vector3(0.6, 1.0, -1.0),
    },
    pulse: {
      eye: new THREE.Vector3(6.4, 5.6, 12),
      look: new THREE.Vector3(0, 1.2, -2),
    },
    "violet-hour": {
      eye: new THREE.Vector3(3.6, 4.8, 10.2),
      look: new THREE.Vector3(1.1, 1.2, -1.6),
    },
    plaza: {
      eye: new THREE.Vector3(5.5, 5.4, 14.5),
      look: new THREE.Vector3(1.2, 2.2, -3.5),
    },
    "amusement-park": {
      eye: new THREE.Vector3(0, 10, 19),
      look: new THREE.Vector3(0, 4.5, -10),
    },
    "water-park": {
      eye: new THREE.Vector3(9.5, 9.5, 19),
      look: new THREE.Vector3(1.5, 2.2, -4),
    },
    speedway: {
      eye: new THREE.Vector3(0, 12, 26),
      look: new THREE.Vector3(0, 1.5, -18),
    },
    apartment: {
      eye: new THREE.Vector3(5.2, 5.2, 8.4),
      look: new THREE.Vector3(-0.4, 0.8, -1.2),
    },
    hospital: {
      eye: new THREE.Vector3(6.4, 6.2, 11),
      look: new THREE.Vector3(0, 1, -2.2),
    },
    precinct: {
      eye: new THREE.Vector3(6.4, 6.2, 11),
      look: new THREE.Vector3(0, 1.0, -2.2),
    },
    jail: {
      eye: new THREE.Vector3(6.4, 6.2, 11),
      look: new THREE.Vector3(0, 1.0, -2.2),
    },
    "haunted-house": {
      eye: new THREE.Vector3(3, 9, 10),
      look: new THREE.Vector3(0, 0.5, -0.5),
    },
    "ice-rink": {
      eye: new THREE.Vector3(0, 8.5, 15),
      look: new THREE.Vector3(0, 0.8, -1),
    },
    // from the sideline, down the field to the end zone and posts
    gridiron: {
      eye: new THREE.Vector3(6, 7, 14),
      look: new THREE.Vector3(0, 2, -6),
    },
    // from behind the bays, out over the range to the skyline
    "driving-range": {
      eye: new THREE.Vector3(2, 4.5, 9),
      look: new THREE.Vector3(0, 0.5, -30),
    },
    salon: {
      eye: new THREE.Vector3(3, 4.6, 8.6),
      look: new THREE.Vector3(0, 1, -2),
    },
    // from by the door, down the aisles of tapes
    "video-store": {
      eye: new THREE.Vector3(-1, 5, 9),
      look: new THREE.Vector3(0.5, 0.8, -2.5),
    },
    // from the stair, over the barrels to the bar and its racks
    "wine-bar": {
      eye: new THREE.Vector3(1.5, 4.6, 9),
      look: new THREE.Vector3(-0.5, 1.1, -3.4),
    },
    // from the back of the lot, over the cars to the screen
    "drive-in": {
      eye: new THREE.Vector3(1.5, 8, 13),
      look: new THREE.Vector3(0, 2, -5.5),
    },
    // from the door, over the carpet to the Skee-Ball lanes
    "boardwalk-arcade": {
      eye: new THREE.Vector3(0, 4.8, 9.6),
      look: new THREE.Vector3(0, 1.2, -3),
    },
    // from the boulevard door, over the sand to the break
    "surf-shack": {
      eye: new THREE.Vector3(-1, 4.4, 12),
      look: new THREE.Vector3(0, 0.6, -6),
    },
    // from the door, past the bench to the back wall, the easel to the left
    pottery: {
      eye: new THREE.Vector3(0, 6.8, 12),
      look: new THREE.Vector3(0, 1.2, -1.5),
    },
    gallery: {
      eye: new THREE.Vector3(1, 5.2, 10.5),
      look: new THREE.Vector3(-0.8, 1.6, -2.4),
    },
    // from the door, over the tables to the case and the tower stand
    patisserie: {
      eye: new THREE.Vector3(-0.5, 4.6, 9),
      look: new THREE.Vector3(-1.2, 1.2, -2.6),
    },
    // from the door, past the buckets to the wrapping counter
    florist: {
      eye: new THREE.Vector3(0, 6, 10.5),
      look: new THREE.Vector3(0, 0.9, -1.2),
    },
    // from the door, down the aisle to the back shelves and the fire
    bookshop: {
      eye: new THREE.Vector3(0.5, 6.2, 11.5),
      look: new THREE.Vector3(-0.3, 1, -1.2),
    },
    // from the stair door, over the loungers and the pool to the skyline
    "hotel-rooftop": {
      eye: new THREE.Vector3(1.5, 6, 11),
      look: new THREE.Vector3(0, 0.4, -4),
    },
    // from the door, over the cafe tables to the counter
    "espresso-lab": {
      eye: new THREE.Vector3(1, 4.6, 8.6),
      look: new THREE.Vector3(-0.5, 1.2, -3.4),
    },
    // from the door, down the nave to the rose window
    "thrift-temple": {
      eye: new THREE.Vector3(0, 5.2, 10),
      look: new THREE.Vector3(0, 1.4, -3.5),
    },
    // from inside the door, past the lounges to the bar and the sunset
    "tiki-bar": {
      eye: new THREE.Vector3(3, 4.4, 9.2),
      look: new THREE.Vector3(-1, 1.1, -3.5),
    },
    // from by the bookcase, over the rug to the bar
    "back-room": {
      eye: new THREE.Vector3(2, 4.6, 8.4),
      look: new THREE.Vector3(-0.5, 1, -3),
    },
    // from by the door, over the crates to the counter
    "vinyl-vault": {
      eye: new THREE.Vector3(-2, 5, 9),
      look: new THREE.Vector3(1, 0.8, -2.5),
    },
    // from by the door, over the tables to the stage
    "jazz-club": {
      eye: new THREE.Vector3(-2, 5, 9),
      look: new THREE.Vector3(0.5, 1, -3.5),
    },
    // from by the door, over the front row to the back
    dealership: {
      eye: new THREE.Vector3(0, 8, 15),
      look: new THREE.Vector3(0, 0.5, -2.5),
    },
    // high over the gate, across the paths to the savanna and elephants
    zoo: {
      eye: new THREE.Vector3(0, 12, 19),
      look: new THREE.Vector3(0, 0, -3),
    },
    // from the trailhead up the winding path into the woods
    forest: {
      eye: new THREE.Vector3(0, 6, 28),
      look: new THREE.Vector3(0, 1.5, 4),
    },
    // wide shot over the farm gate across the crop field, barn, and pastures
    farm: {
      eye: new THREE.Vector3(0, 14, 25),
      look: new THREE.Vector3(0, 1.5, -2),
    },
    // wide shot over the garden gate looking across the raised beds
    garden: {
      eye: new THREE.Vector3(0, 14, 27),
      look: new THREE.Vector3(0, 0.5, 2.5),
    },
    // from by the door, over the floor piano to the band
    "music-studio": {
      eye: new THREE.Vector3(2, 5.4, 9.4),
      look: new THREE.Vector3(0, 0.8, -2.4),
    },
    // from behind the net, high over the whole field
    paintball: {
      eye: new THREE.Vector3(0, 10, 15),
      look: new THREE.Vector3(0, 0, -2),
    },
    // from over the checkouts, down the aisles to the freezers
    market: {
      eye: new THREE.Vector3(4, 6.5, 11),
      look: new THREE.Vector3(-1, 0.5, -3),
    },
    // high over the doorway end, across the whole arena
    "laser-tag": {
      eye: new THREE.Vector3(0, 9, 13),
      look: new THREE.Vector3(0, 0, -1.5),
    },
    // from by the door, over the couches to the counter
    "green-haze": {
      eye: new THREE.Vector3(2.6, 4.6, 8.4),
      look: new THREE.Vector3(0, 1, -2),
    },
    piercing: {
      eye: new THREE.Vector3(2.4, 4, 7),
      look: new THREE.Vector3(0, 1, -1.6),
    },
    // from by the door, down the hall of exhibits
    museum: {
      eye: new THREE.Vector3(3, 6, 10),
      look: new THREE.Vector3(0, 0.5, -2),
    },
    bistro: {
      eye: new THREE.Vector3(3.4, 4.2, 8.6),
      look: new THREE.Vector3(0, 0.8, 0.6),
    },
    // from the door, down the aisle to the piano and the moon
    lune: {
      eye: new THREE.Vector3(2.4, 4.6, 9.4),
      look: new THREE.Vector3(0, 0.6, -1.4),
    },
    "sushi-bar": {
      eye: new THREE.Vector3(3.4, 4.2, 8.6),
      look: new THREE.Vector3(0, 0.8, 0.6),
    },
    "ramen-shop": {
      eye: new THREE.Vector3(3.4, 4.2, 8.6),
      look: new THREE.Vector3(0, 0.8, 0.6),
    },
    "halo-halo-cafe": {
      eye: new THREE.Vector3(3.4, 4.2, 8.6),
      look: new THREE.Vector3(0, 0.8, 0.6),
    },
    // from by the door, over the booths and the skaters' loop to the counter
    "skate-diner": {
      eye: new THREE.Vector3(4, 6, 10),
      look: new THREE.Vector3(-0.5, 0, -2),
    },
    // from up the beach, out over the shells to the lagoon and the cave
    "mermaid-cove": {
      eye: new THREE.Vector3(3, 4.5, 13),
      look: new THREE.Vector3(0, 0, -4),
    },
    // from up the sand, over the shack and the shallows to the dive buoy
    "open-water": {
      eye: new THREE.Vector3(4.5, 3.4, 16),
      look: new THREE.Vector3(0, 0.5, 3),
    },
    // from behind the diver's start, down the reef toward the wreck
    "reef-dive": {
      eye: new THREE.Vector3(3, 3.4, 9),
      look: new THREE.Vector3(-1, 1.2, -8),
    },
    // from behind the south baseline, down the court to the pro
    courtside: {
      eye: new THREE.Vector3(6, 7, 20),
      look: new THREE.Vector3(0, 0, -2),
    },
    // from by the door, past the judges and up the runway to backstage
    catwalk: {
      eye: new THREE.Vector3(5.5, 6, 14),
      look: new THREE.Vector3(0, 0.4, -2.5),
    },
    // from the landing, down the long dock to the yachts and the sea
    marina: {
      eye: new THREE.Vector3(5, 6, 13),
      look: new THREE.Vector3(0, 0, -6),
    },
    // from aft over the deck towards the bow and city skyline
    yacht: {
      eye: new THREE.Vector3(0, 7.5, 13),
      look: new THREE.Vector3(0, 1.4, -8),
    },
    // from by the door, over the spring floor to the judges
    "boxing-gym": {
      eye: new THREE.Vector3(6, 5, 8),
      look: new THREE.Vector3(0, 1, 0),
    },
    gym: {
      eye: new THREE.Vector3(4, 6.5, 13),
      look: new THREE.Vector3(0, 1, -2),
    },
    // from the bleachers, over the bowl and funbox to the half-pipe
    skatepark: {
      eye: new THREE.Vector3(2, 7.5, 14),
      look: new THREE.Vector3(0, 1, -3),
    },
    // from over the benches, across the rink to the DJ and the neon
    "roller-rink": {
      eye: new THREE.Vector3(3, 6.5, 13.5),
      look: new THREE.Vector3(0, 1, -2),
    },
    // from over the doors, up the hall to the stores, balcony and neon
    galleria: {
      eye: new THREE.Vector3(4, 7, 14),
      look: new THREE.Vector3(-1, 2.5, -4),
    },
    // from over the door, along the boodle table to the capiz windows
    "kamayan-hall": {
      eye: new THREE.Vector3(4.5, 4.6, 9.5),
      look: new THREE.Vector3(-0.8, 0.8, -2),
    },
    // from the tunnel end, down the court to the hoop and the stands
    dome: {
      eye: new THREE.Vector3(3, 5.5, 13),
      look: new THREE.Vector3(0, 2, -3),
    },
    // from behind the spot, over the box to the goal and the end stand
    stadium: {
      eye: new THREE.Vector3(4, 6.5, 14),
      look: new THREE.Vector3(0, 1.5, -5),
    },
    // from behind the concourse, over the three greens to the sea
    "mini-golf": {
      eye: new THREE.Vector3(-1, 7.5, 14),
      look: new THREE.Vector3(-0.5, 0, -1),
    },
    // from over the door, across the dance floor to the band
    "la-noche": {
      eye: new THREE.Vector3(2.8, 5, 10.5),
      look: new THREE.Vector3(-0.4, 1.4, -2.6),
    },
    // from over the airlock door, across the floor to the window and its planet
    orbit: {
      eye: new THREE.Vector3(1.5, 5.4, 13.5),
      look: new THREE.Vector3(0.5, 1.6, -3.5),
    },
    // from over the door, across the carpet to the cabinets
    "arcade-bar": {
      eye: new THREE.Vector3(2.4, 4.6, 10.5),
      look: new THREE.Vector3(-0.4, 1.2, -2.6),
    },
    // from over the concourse, down the lanes to the pins and the hood
    bowling: {
      eye: new THREE.Vector3(-2.5, 4.8, 11.5),
      look: new THREE.Vector3(0.4, 0.6, -3),
    },
    // from over the door, across the booths to the stage and its screen
    karaoke: {
      eye: new THREE.Vector3(2.6, 4.6, 10),
      look: new THREE.Vector3(-0.3, 1.5, -2.6),
    },
    // from over the alley door, down the floor to the container
    warehouse: {
      eye: new THREE.Vector3(3.2, 4.4, 11.5),
      look: new THREE.Vector3(-0.4, 2, -3),
    },
    // from over the door, down the room to the DJ and the neon
    "sugar-rush": {
      eye: new THREE.Vector3(3.2, 5.4, 10.5),
      look: new THREE.Vector3(-0.4, 1.2, -1.8),
    },
    // from past the south-east corner, across the deck to the bar and skyline
    "rooftop-bar": {
      eye: new THREE.Vector3(4, 8, 13.5),
      look: new THREE.Vector3(-2, 0.6, 0.5),
    },
    aquarium: {
      eye: new THREE.Vector3(5.5, 5.4, 12.5),
      look: new THREE.Vector3(0, 1.6, -2.5),
    },
    "filipino-joint": {
      eye: new THREE.Vector3(0, 4.4, 10.4),
      look: new THREE.Vector3(0, 1.3, -1.2),
    },
    "boba-matcha": {
      eye: new THREE.Vector3(0, 4.4, 10.4),
      look: new THREE.Vector3(0, 1.3, -1.2),
    },
    "ube-bakery": {
      eye: new THREE.Vector3(0, 4.4, 10.4),
      look: new THREE.Vector3(0, 1.3, -1.2),
    },
    // Across the arrival plaza, with the avenue and rooflines in view.
    city: {
      eye: new THREE.Vector3(-16, 14, 43),
      look: new THREE.Vector3(16, 10, -25),
    },
  };

// Close-up on a prop worth a look; rooms without one fall back to the wide shot.
const DETAIL_SHOTS: Partial<
  Record<RoomId, { eye: THREE.Vector3; look: THREE.Vector3 }>
> = {
  "velvet-room": {
    eye: new THREE.Vector3(-3.6, 2.4, -2.4),
    look: new THREE.Vector3(-0.8, 1.9, -5.8),
  },
  pulse: {
    eye: new THREE.Vector3(2.5, 2.2, 1),
    look: new THREE.Vector3(0, 2.4, -6),
  },
  "violet-hour": {
    eye: new THREE.Vector3(0, 2, 2),
    look: new THREE.Vector3(0, 2, -6),
  },
  plaza: {
    eye: new THREE.Vector3(2.6, 1.8, -0.4),
    look: new THREE.Vector3(0.8, 2.2, -3.6),
  },
};

// How far (meters) the camera may orbit from its target, per room. Small rooms
// stay tight; the city's wide shot is high above it, so it needs far more range.
const MAX_DISTANCE: Record<RoomId, number> = {
  "velvet-room": 18,
  pulse: 18,
  "violet-hour": 18,
  "filipino-joint": 18,
  "boba-matcha": 18,
  "ube-bakery": 18,
  plaza: 18,
  "amusement-park": 18,
  "water-park": 18,
  apartment: 18,
  jail: 18,
  precinct: 18,
  hospital: 18,
  aquarium: 18,
  "ice-rink": 22,
  "rooftop-bar": 20,
  "sugar-rush": 18,
  warehouse: 20,
  karaoke: 16,
  bowling: 22,
  "arcade-bar": 18,
  orbit: 20,
  "la-noche": 18,
  "mini-golf": 24,
  dome: 24,
  "kamayan-hall": 16,
  galleria: 24,
  "roller-rink": 22,
  skatepark: 26,
  gridiron: 30,
  "driving-range": 60,
  marina: 30,
  yacht: 28,
  courtside: 32,
  catwalk: 20,
  "mermaid-cove": 24,
  "open-water": 40,
  "reef-dive": 22,
  "skate-diner": 20,
  museum: 20,
  salon: 16,
  piercing: 14,
  "green-haze": 16,
  "laser-tag": 22,
  market: 20,
  paintball: 24,
  "music-studio": 16,
  zoo: 34,
  dealership: 24,
  "jazz-club": 16,
  "vinyl-vault": 14,
  "back-room": 14,
  "tiki-bar": 16,
  "thrift-temple": 16,
  "espresso-lab": 14,
  "hotel-rooftop": 18,
  bookshop: 18,
  patisserie: 14,
  florist: 16,
  gallery: 17,
  pottery: 15,
  "surf-shack": 20,
  "boardwalk-arcade": 16,
  "drive-in": 20,
  "wine-bar": 14,
  "video-store": 14,
  farm: 36,
  forest: 30,
  garden: 36,
  "halo-halo-cafe": 14,
  "ramen-shop": 14,
  "sushi-bar": 14,
  lune: 14,
  bistro: 14,
  "boxing-gym": 14,
  gym: 22,
  stadium: 30,
  "haunted-house": 16,
  // the track sits far back, so the Speedway's wide shot needs more orbit range
  speedway: 60,
  city: 300,
};

/** Closer than this to her (meters), the camera keeps out of the room's walls. */
const CLOSE_RANGE = 4;
/** How long after a zoom in the camera keeps coming round to her front. */
const SETTLE_SECONDS = 0.8;

// scratch vectors, reused every frame (the frame loop allocates nothing)
const Y = new THREE.Vector3(0, 1, 0);
const moved = new THREE.Vector3();
const goalPos = new THREE.Vector3();
const goalTarget = new THREE.Vector3();
const chest = new THREE.Vector3();
// a fingerprint of where the camera and she were when the walls were last checked
const wallKey = new THREE.Vector3();
const wallSeen = new THREE.Vector3(NaN, NaN, NaN);

/**
 * Orbit camera that follows the player without fighting the user's orbit,
 * and flies between the room, full-look and face shots.
 */
export function CameraRig({
  player,
  view,
  room,
  body = "feminine",
}: {
  player: Player;
  /** Which shot to frame: the room, her full look or her face. */
  view: View;
  room: RoomId;
  /** Her build: the portrait aims at the middle of her head. */
  body?: "feminine" | "masculine";
}) {
  const controls = useRef<OrbitImpl>(null);
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  const calm = useReducedMotion();
  const flags = useMemo(
    () => (typeof location !== "undefined" ? readFlags(location.search) : null),
    [],
  );
  useEffect(() => {
    if (flags?.fov && camera instanceof THREE.PerspectiveCamera) {
      camera.fov = flags.fov;
      camera.updateProjectionMatrix();
    }
  }, [flags?.fov, camera]);
  // a night may swap the room's overview for one that shows what it's about
  const nightId = useNight(room)?.id;
  const nightShot = useMemo(() => {
    const v = nightId && nightView(nightId, room);
    return v
      ? { eye: new THREE.Vector3(...v.eye), look: new THREE.Vector3(...v.look) }
      : undefined;
  }, [nightId, room]);
  const nightShotRef = useRef(nightShot);
  nightShotRef.current = nightShot;
  // where she (or her ride's seat) was last frame, so the camera moves with her
  const last = useRef(player.pos.clone());
  // a flight to the goal shot in progress: `t` seconds elapsed (it ends after
  // 1.4 s), `snap` jumps there at once (a new room, or reduced motion)
  const fly = useRef<{ t: number; snap: boolean } | null>(null);
  // a night starting (or ending) while she is here: glide to the new shot
  useEffect(() => {
    fly.current = { t: 0, snap: calm };
  }, [nightShot, calm]);
  // runtime cam override changes (?cam=, dev panel or __dd): snap/fly to it
  useEffect(() => {
    return subscribeCamOverride((shot) => {
      fly.current = { t: 0, snap: shot ? true : calm };
      invalidate();
    });
  }, [calm, invalidate]);
  // the view and player the camera last framed (a change starts a flight)
  const shown = useRef<{ view: View; player: Player } | null>(null);
  // whether she was seated last frame (boarding a ride re-frames close views)
  const seated = useRef(false);
  // whether the controls were disabled last frame (a hand-back flies to the shot)
  const held = useRef(false);
  // wheel notches and pinches since the last frame, as one zoom factor
  const zoom = useRef(1);
  // seconds left in which a zoom's swing round to her front keeps settling
  const settle = useRef(0);
  // the room's walls for the close camera, built on first use
  const walls = useRef<{
    room: RoomId;
    inside: (x: number, z: number) => boolean;
  } | null>(null);

  // OrbitControls owns the intended eye and heading. When the city shell logic
  // below shortens the boom for a frame, `applied` is set; the early (-2)
  // frame callback restores the real pose before the controls update, so the
  // shorter boom is rendered for the current frame only.
  const shellCamera = useMemo(
    () => ({
      eye: new THREE.Vector3(),
      rotation: new THREE.Quaternion(),
      aim: new THREE.Vector3(),
      direction: new THREE.Vector3(),
      applied: false,
      distance: Infinity,
    }),
    [],
  );
  useFrame(() => {
    if (shellCamera.applied) {
      camera.position.copy(shellCamera.eye);
      camera.quaternion.copy(shellCamera.rotation);
      shellCamera.applied = false;
    }
  }, -2);

  // Wheel and pinch zoom on her (cameraZoom.ts), not on the orbit target,
  // which in a room's overview sits far from her: OrbitControls' own dolly
  // is off, and these feed `zoom`, applied in the frame loop.
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // a line or page delta is a notch; pixel deltas (trackpads) scale;
      // scrolling up (negative) zooms in
      const notches =
        e.deltaMode === WheelEvent.DOM_DELTA_PIXEL
          ? e.deltaY / 100
          : Math.sign(e.deltaY);
      zoom.current *= ZOOM_STEP ** -notches;
    };
    const touches = new Map<number, { x: number; y: number }>();
    let spread = 0;
    const span = () => {
      const [a, b] = [...touches.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      spread = span();
    };
    const onMove = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const next = span();
      if (spread > 0 && next > 0) zoom.current *= spread / next;
      spread = next;
    };
    const onUp = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      spread = span();
    };
    // + and - zoom from the keyboard, unless she is typing or a shortcut is held
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const notches = keyZoomNotches(e.key);
      if (notches === 0) return;
      const el = e.target;
      if (
        el instanceof HTMLElement &&
        (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
      )
        return;
      zoom.current *= KEY_ZOOM_STEP ** notches;
    };
    window.addEventListener("keydown", onKey);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    };
  }, [canvas]);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    // the Speedway's chase camera owns the view while a car is driven, and
    // a room may hold it (the surf shack ride, the catwalk: cameraHold)
    c.enabled = driving.session === null && cameraHold.by === null;
    if (!c.enabled) {
      zoom.current = 1;
      held.current = true;
      // a car carries her across the city meanwhile: don't replay that move
      last.current.copy(player.pos);
      return;
    }
    if (held.current) {
      // handed back: fly from wherever the room left it to the usual shot
      held.current = false;
      fly.current = { t: 0, snap: calm };
    }
    if (shown.current?.player !== player) {
      // new room or first frame: cut straight to the shot
      shown.current = { view, player };
      last.current.copy(player.pos);
      fly.current = { t: 0, snap: true };
    } else if (shown.current.view !== view) {
      shown.current = { view, player };
      fly.current = { t: 0, snap: calm };
    } else if (
      Boolean(player.seat) !== seated.current &&
      view !== "room" &&
      view !== "detail"
    ) {
      // boarding or leaving a ride turns her: frame the close view again
      fly.current = { t: 0, snap: calm };
    }
    seated.current = Boolean(player.seat);
    // a ride's seat carries the doll away from her walker: follow the seat
    // close views ride along with a seat; the room view stays an overview,
    // watching the ride from where she boarded
    const overview = view === "room" || view === "detail";
    const at = (!overview && player.seat?.position) || player.pos;
    const camOverride = getCamOverride();
    moved.subVectors(at, last.current);
    last.current.copy(at);
    // a pinned screenshot camera (?cam=) stays where it was put
    if (!(camOverride && overview)) {
      camera.position.add(moved);
      c.target.add(moved);
    }
    const f = fly.current;
    if (f) {
      if (view === "room" || view === "detail") {
        const shot =
          camOverride ??
          (view === "room" ? nightShotRef.current : undefined) ??
          ((view === "detail" && DETAIL_SHOTS[room]) || ROOM_SHOTS[room]);
        // the city's wide shot is framed around the plaza: it follows her
        // instead (a flight back to the overview must not land at the plaza)
        const framed =
          shot === ROOM_SHOTS.city
            ? arrivalShot(
                shot,
                [player.pos.x, player.pos.z],
                CITY_SPAWN.position,
              )
            : shot;
        goalPos.copy(framed.eye);
        goalTarget.copy(framed.look);
      } else {
        const v = followCameraShot(view, {
          dist: flags?.dist,
          pitch: flags?.pitch,
          height: flags?.height,
          relCam: flags?.cam?.kind === "relative" ? flags.cam.off : null,
        });
        goalPos
          .set(v.off[0], v.off[1], v.off[2])
          .applyAxisAngle(Y, player.seat?.yaw ?? player.yaw)
          .add(at);
        goalTarget.copy(at).setY(at.y + v.look);
      }
      const k = f.snap || camOverride ? 1 : 1 - Math.exp(-dt * 5);
      camera.position.lerp(goalPos, k);
      c.target.lerp(goalTarget, k);
      f.t += dt;
      if (f.snap || f.t > 1.4) fly.current = null;
    }
    // the middle of her head, for the portrait to aim at (seated, she is lower)
    const eyes = faceHeightOf(body, Boolean(player.seat?.sit));
    const zoomed = zoom.current !== 1;
    if (zoomed) {
      // a zoom takes over from a flight still under way; it glides over a
      // few frames (all at once with reduced motion)
      fly.current = null;
      let k = calm ? zoom.current : zoom.current ** Math.min(1, dt * 10);
      if (Math.abs(Math.log(zoom.current / k)) < 1e-3) k = zoom.current;
      zoom.current /= k;
      const d = camera.position.distanceTo(chest.copy(at).setY(at.y + 1));
      // aim at the height that suits where this step ends up
      const { camera: eye, target } = zoomAbout(
        camera.position.toArray(),
        c.target.toArray(),
        [at.x, at.y + focusHeight(d * k, eyes), at.z],
        k,
        MIN_ZOOM,
        MAX_DISTANCE[room],
      );
      camera.position.fromArray(eye);
      // the last stretch of a zoom centers her face, wherever the overview aimed
      const face: Vec3 = [at.x, at.y + eyes, at.z];
      c.target.fromArray(
        portraitTarget(target, face, camera.position.distanceTo(chest)),
      );
      // zooming in on her face brings the camera round to her front
      if (k < 1) settle.current = SETTLE_SECONDS;
      if (k < 1) {
        camera.position.fromArray(
          swingToFront(
            camera.position.toArray(),
            face,
            player.seat?.yaw ?? player.yaw,
            (1 - k) * 4 * portraitAmount(camera.position.distanceTo(chest)),
          ),
        );
      }
      canvas.dataset.camDistance = camera.position
        .distanceTo(chest.copy(at).setY(at.y + eyes))
        .toFixed(2);
    }
    if (!zoomed && settle.current > 0) {
      // after the zoom: the swing finishes, even if the view was still flying
      // (the dressing room opens its own shot as she zooms)
      settle.current -= dt;
      chest.copy(at).setY(at.y + 1);
      const t = portraitAmount(camera.position.distanceTo(chest));
      if (t > 0) {
        camera.position.fromArray(
          swingToFront(
            camera.position.toArray(),
            [at.x, at.y + eyes, at.z],
            player.seat?.yaw ?? player.yaw,
            Math.min(1, dt * 8) * t,
          ),
        );
      }
    }
    c.update();
    // for screenshots and tests: how high above her face the camera looks from
    const reading = zoomed || settle.current > 0;
    if (reading)
      canvas.dataset.camElevation = (
        (Math.atan2(
          camera.position.y - (at.y + eyes),
          Math.hypot(camera.position.x - at.x, camera.position.z - at.z),
        ) *
          180) /
        Math.PI
      ).toFixed(1);
    if (reading)
      canvas.dataset.camFront = (
        (Math.abs(
          Math.atan2(
            Math.sin(
              Math.atan2(camera.position.x - at.x, camera.position.z - at.z) -
                (player.seat?.yaw ?? player.yaw),
            ),
            Math.cos(
              Math.atan2(camera.position.x - at.x, camera.position.z - at.z) -
                (player.seat?.yaw ?? player.yaw),
            ),
          ),
        ) *
          180) /
        Math.PI
      ).toFixed(0);
    // up close, indoors: out of the walls (an overview is far past them)
    if (walls.current?.room !== room)
      walls.current = { room, inside: roomInside(ROOMS[room].walkable) };
    chest.copy(at).setY(at.y + 1);
    const away = camera.position.distanceTo(chest);
    // (only when the camera or she has moved: the check builds a few tuples)
    wallKey.set(
      camera.position.x,
      camera.position.y + at.x * 7,
      camera.position.z + at.z * 13,
    );
    if (
      room !== "city" &&
      away < CLOSE_RANGE &&
      !wallKey.equals(wallSeen) &&
      !walls.current.inside(camera.position.x, camera.position.z)
    ) {
      const pulled = pullInside(
        camera.position.toArray(),
        [at.x, at.y + 1.1, at.z],
        walls.current.inside,
      );
      camera.position.fromArray(pulled);
    }
    wallSeen.copy(wallKey);
    if (room === "city" && !camOverride) {
      const s = shellCamera;
      let approach = Infinity;
      // how far she is from the nearest shell's footprint (0 inside it)
      for (const shell of WALK_INS) {
        const [a, , b] = shell.footprint;
        const dx = Math.max(
          Math.min(a[0], b[0]) - at.x,
          0,
          at.x - Math.max(a[0], b[0]),
        );
        const dz = Math.max(
          Math.min(a[1], b[1]) - at.z,
          0,
          at.z - Math.max(a[1], b[1]),
        );
        approach = Math.min(approach, Math.hypot(dx, dz));
      }
      if (approach < 14) {
        s.eye.copy(camera.position);
        s.rotation.copy(camera.quaternion);
        // The wide city overview aims across the plaza. Bring that pivot
        // continuously to the walker on approach, retaining the orbit heading.
        const weight = Math.min(1, (14 - approach) / 6);
        s.aim.copy(c.target).lerp(chest, overview ? weight : 0);
        s.direction.subVectors(camera.position, c.target);
        const orbit = s.direction.length();
        const wanted = overview
          ? orbit + (Math.min(orbit, 5) - orbit) * weight
          : orbit;
        s.direction.normalize();
        goalPos.copy(s.aim).addScaledVector(s.direction, wanted);
        const fraction = cameraClearance(
          s.aim.x,
          s.aim.y,
          s.aim.z,
          goalPos.x,
          goalPos.y,
          goalPos.z,
        );
        const clear = wanted * fraction;
        s.distance = Math.min(
          clear,
          Number.isFinite(s.distance)
            ? s.distance +
                (clear - s.distance) *
                  (1 - Math.exp(-8 * liveRush.cameraDamp * dt))
            : clear,
        );
        camera.position.copy(s.aim).addScaledVector(s.direction, s.distance);
        camera.lookAt(s.aim);
        s.applied = true;
      } else s.distance = Infinity;
    }
    // a face wants a longer lens than the room does; ?fov overrides both
    if (camera instanceof THREE.PerspectiveCamera) {
      const fov = flags?.fov ?? portraitFov(away) + liveRush.fovDelta;
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={!calm}
      enableZoom={false}
      minDistance={MIN_ZOOM}
      maxDistance={MAX_DISTANCE[room]}
      maxPolarAngle={Math.PI / 2 - 0.06}
      minPolarAngle={0.15}
    />
  );
}
