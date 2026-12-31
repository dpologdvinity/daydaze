// The park's band shell (src/game/city/events/bandShell.ts): the white half-dome
// (Sketchfab "Cartoon Open Air Stage", CC BY), folding chairs, the band's
// instruments and music stands, and, while the park band is on stage (it plays
// every half hour from 10:00 to 17:30 on the city (New York) clock; `?time=HH:MM`
// pins and runs it), the band and the audience as dolls, seated on the picnic
// blankets and chairs or swaying at the edge. The music comes from
// src/audio/parkBand.ts, louder the closer you are. Mounted only near the
// shell, so the rest of the city pays nothing; the low tier draws the band
// only (no audience dolls).
// The canvas carries `data-band` (playing, onstage or off), `data-band-tune`
// and `data-band-dolls` for the browser tests.

import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  Suspense,
} from "react";
import type * as THREE from "three";
import {
  BAND,
  BAND_Y,
  AUDIENCE_DRAWN,
  FIRST_SET,
  CHAIRS,
  CROWD,
  STAGE_Y,
  bandAt,
  bandHint,
  bandOnStage,
  shellDistance,
  shellNear,
  type BandNow,
} from "../../../game/city/events/bandShell.ts";
import { BAND_SHELL } from "../../../game/city/park/park.ts";
import { citySecondsOf } from "../../../game/city/weather/cityClock.ts";
import { parseTimeFlag } from "../../../game/city/weather/daylight.ts";
import { ParkBand } from "../../../audio/parkBand.ts";
import { Doll } from "../../avatar/Doll.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { useDetail } from "../../world/quality.ts";
import { dimMeshes } from "../street/CityFurniture.tsx";
import { bandDesk } from "./bandDesk.ts";
import { devDaySeconds, useDaylight } from "../weather/daylight.ts";
import { disposeInstanced } from "../dispose.ts";
import { propParts, type PropSpot } from "../instancedProps.ts";
import { usePreloadNear } from "../preloadNear.ts";
import { typedKeys } from "../../../game/core/typed.ts";

/** Model files, by role; instanced through `propParts` (not drawn as dolls). */
const URLS = {
  shell: "/models/park/band-shell.glb",
  chair: "/models/park/lawn-chair.glb",
  trumpet: "/models/park/band-trumpet.glb",
  sax: "/models/park/band-sax.glb",
  drum: "/models/park/band-drum.glb",
  stand: "/models/park/band-stand.glb",
} as const;
const KEYS = typedKeys(URLS);
const PATHS = KEYS.map((k) => URLS[k]);
/** Where the shell stands, and how far off its models start to fetch. */
const SHELL_AT: readonly [number, number] = [BAND_SHELL.x, BAND_SHELL.z];
/** Meters from the shell at which its models start downloading. */
const PRELOAD_RANGE = 260;

/** The earshot at which the overlay's band card shows (m). */
const CARD_RANGE = 28;
/** Seconds between re-evaluations of the schedule, card and who is drawn. */
const REPICK = 0.75;

/** When the page loaded (ms), so a `?time=` pin keeps running from there. */
const loadedAt = Date.now();
const pinned = parseTimeFlag(location.search);
/** `?band=<s>`: hold the clock `s` seconds into the first set (NaN when absent). */
const held = Number(
  new URLSearchParams(location.search).get("band") ?? Number.NaN,
);
/** Dev panel pin, seconds into the first set (dev builds only). */
let devBandSeconds: number | null = null;
const devBandListeners = new Set<() => void>();

/** Dev panel: pin the band clock to `seconds` into the first set, or null for live. */
export function setDevBandSeconds(seconds: number | null): void {
  if (!import.meta.env?.DEV) return;
  devBandSeconds =
    seconds !== null && Number.isFinite(seconds) ? seconds : null;
  for (const fn of devBandListeners) fn();
}

/** Returns the active dev band pin in seconds into the first set, or null. */
export function getDevBandSeconds(): number | null {
  return import.meta.env?.DEV ? devBandSeconds : null;
}

/** Subscribes to dev band clock override changes. */
export function subscribeDevBand(fn: () => void): () => void {
  devBandListeners.add(fn);
  return () => devBandListeners.delete(fn);
}

/**
 * Seconds into the day on the city (New York) clock. A `?time=` pin runs on from
 * there; `?band=30` holds the clock 30 s into the day's first set (10:00), so
 * a screenshot or test catches the band mid-tune however long the page takes
 * to load.
 */
export function bandClock(): number {
  if (import.meta.env?.DEV && devBandSeconds !== null) {
    return FIRST_SET + devBandSeconds;
  }
  if (Number.isFinite(held)) return FIRST_SET + held;
  const dev = devDaySeconds();
  if (dev !== null) return dev;
  if (pinned !== null) return pinned * 3600 + (Date.now() - loadedAt) / 1000;
  return citySecondsOf(new Date());
}

/**
 * Mounts the shell scene only within earshot (`shellNear`) and starts fetching
 * its models from `PRELOAD_RANGE` away.
 */
export function BandShell({ player }: { player: Player }): JSX.Element | null {
  const [near, setNear] = useState(false);
  useFrame(() => {
    const now = shellNear(player.pos.x, player.pos.z);
    if (now !== near) setNear(now);
  });
  usePreloadNear(player, SHELL_AT, PRELOAD_RANGE, PATHS);
  // its own Suspense, so the shell's models never hold the rest of the city
  return near ? (
    <Suspense fallback={null}>
      <Shell player={player} />
    </Suspense>
  ) : null;
}

/** The instruments' spots: held in front of each musician, stands before them. */
function bandSpots(): Map<"trumpet" | "sax" | "drum" | "stand", PropSpot[]> {
  const by = new Map<"trumpet" | "sax" | "drum" | "stand", PropSpot[]>();
  const add = (k: "trumpet" | "sax" | "drum" | "stand", s: PropSpot) =>
    by.set(k, [...(by.get(k) ?? []), s]);
  const floor = BAND_Y + STAGE_Y;
  for (const m of BAND) {
    const [x, z] = m.at;
    if (m.instrument === "trumpet")
      add("trumpet", {
        x,
        y: floor + 1.2,
        z: z - 0.3,
        yaw: Math.PI / 2,
        scale: 1,
      });
    else if (m.instrument === "sax")
      add("sax", { x: x + 0.1, y: floor + 0.7, z: z - 0.25, yaw: 0, scale: 1 });
    else if (m.instrument === "drum")
      add("drum", { x, y: floor + 0.55, z: z - 0.45, yaw: 0, scale: 1 });
    if (m.instrument !== "baton")
      add("stand", { x, y: floor, z: z - 0.9, yaw: Math.PI, scale: 1 });
  }
  return by;
}

/**
 * The shell, chairs, instruments and stands as instanced meshes, plus the
 * band and audience dolls chosen by the schedule. Also drives the band sound
 * and `bandDesk` for the overlay card, and mirrors its state onto the canvas
 * `data-band*` attributes for tests.
 */
function Shell({ player }: { player: Player }): JSX.Element {
  const low = useDetail() === "low";
  const canvas = useThree((s) => s.gl.domElement);
  const gltfs = useGLTF(PATHS);
  const { neon } = useDaylight();
  const parts = useMemo(() => {
    const scenes = Object.fromEntries(
      KEYS.map((k, i) => [k, gltfs[i]?.scene] as const),
    );
    const out: THREE.InstancedMesh[] = [];
    const place = (
      scene: THREE.Object3D | undefined,
      spots: readonly PropSpot[],
    ) => {
      if (scene && spots.length > 0) out.push(...propParts(scene, spots));
    };
    place(scenes.shell, [
      // the model opens toward +z; turned to open north onto the lawn
      { x: BAND_SHELL.x, y: BAND_Y, z: BAND_SHELL.z, yaw: Math.PI, scale: 1 },
    ]);
    place(
      scenes.chair,
      CHAIRS.map((c) => ({
        x: c.at[0],
        y: BAND_Y,
        z: c.at[1],
        yaw: c.yaw,
        scale: 1,
      })),
    );
    const spots = bandSpots();
    for (const k of ["trumpet", "sax", "drum", "stand"] as const)
      place(scenes[k], spots.get(k) ?? []);
    return out;
  }, [gltfs]);
  useEffect(() => () => disposeInstanced(parts, true), [parts]);
  useEffect(() => dimMeshes(parts, 1 - 0.55 * neon), [parts, neon]);

  // the band's schedule, its sound and who is drawn
  const sound = useMemo(() => new ParkBand(), []);
  useEffect(
    () => () => {
      sound.stop();
      bandDesk.set({ near: false, hint: "", playing: false });
      delete canvas.dataset.band;
      delete canvas.dataset.bandTune;
      delete canvas.dataset.bandDolls;
    },
    [sound, canvas],
  );
  const [now, setNow] = useState<BandNow>(() => bandAt(bandClock()));
  const [shown, setShown] = useState<readonly number[]>([]);
  // clock.elapsedTime of the last schedule/doll re-pick and the last sound update
  const lastPick = useRef(-Infinity);
  const lastSound = useRef(0);
  // the whole band always, then the audience nearest to you (indices into `people`)
  const DRAWN = BAND.length + AUDIENCE_DRAWN[low ? "low" : "high"];
  const people = useMemo(
    () => [
      ...BAND.map((m) => ({ at: m.at })),
      ...CROWD.map((c) => ({ at: c.at })),
    ],
    [],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // bandAt builds a Date and an object: only look at the band when the
    // sound update or the re-pick is due, not every frame
    const soundDue = t - lastSound.current > 0.15;
    if (!soundDue && t - lastPick.current < REPICK) return;
    const d = shellDistance(player.pos.x, player.pos.z);
    const current = bandAt(bandClock());
    if (soundDue) {
      lastSound.current = t;
      sound.update(current, d);
    }
    if (t - lastPick.current < REPICK) return;
    lastPick.current = t;
    const onStage = bandOnStage(current);
    if (
      current.playing !== now.playing ||
      (current.playing && now.playing && current.tune !== now.tune) ||
      (!current.playing && !now.playing && current.onStage !== now.onStage)
    )
      setNow(current);
    const hint = bandHint(current);
    const card = d < CARD_RANGE;
    const desk = bandDesk.get();
    if (
      desk.hint !== hint ||
      desk.near !== card ||
      desk.playing !== current.playing
    )
      bandDesk.set({ near: card, hint, playing: current.playing });
    // every REPICK seconds, so these small allocations stay off the per-frame path
    const next = onStage
      ? [
          ...BAND.map((_, i) => i),
          ...people
            .map((p, i) => ({
              i,
              d: Math.hypot(p.at[0] - player.pos.x, p.at[1] - player.pos.z),
            }))
            .slice(BAND.length)
            .sort((a, b) => a.d - b.d)
            .slice(0, DRAWN - BAND.length)
            .map((n) => n.i),
        ]
      : [];
    if (next.length !== shown.length || next.some((i) => !shown.includes(i)))
      setShown(next);
  });
  useEffect(() => {
    canvas.dataset.band = now.playing
      ? "playing"
      : bandOnStage(now)
        ? "onstage"
        : "off";
    canvas.dataset.bandTune = now.playing ? now.tune.song.id : "";
    canvas.dataset.bandDolls = String(shown.length);
  }, [canvas, now, shown.length]);

  return (
    <>
      {parts.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      {shown.map((i) => {
        if (i < BAND.length) {
          const m = BAND[i];
          return (
            <group
              key={i}
              position={[m.at[0], BAND_Y + STAGE_Y, m.at[1]]}
              rotation-y={m.yaw}
            >
              <Doll
                look={m.look}
                mood={now.playing ? "dance" : "idle"}
                dance="groove"
                seed={800 + i}
              />
            </group>
          );
        }
        const c = CROWD[i - BAND.length];
        return (
          <group
            key={i}
            // a seat's height, less where a sitting doll's thighs come to
            position={[
              c.at[0],
              BAND_Y + (c.pose === "sit" ? c.seat - 0.48 : 0),
              c.at[1],
            ]}
            rotation-y={c.yaw}
          >
            <Doll
              look={c.look}
              mood={c.pose === "sit" ? "sit" : now.playing ? "dance" : "idle"}
              dance="hip-sway"
              seed={820 + i}
            />
          </group>
        );
      })}
    </>
  );
}
