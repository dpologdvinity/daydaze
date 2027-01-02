// The walk-in venues' real rooms inside their city storefronts (#669): the
// nearest one or two pilot rooms near the player are drawn as children of
// their placement (game/city/buildings/walkIns.ts), so they show through the glass and
// the player walks in among their tables, NPCs and seats. Each is the same room
// component its standalone scene uses (World passes `renderRoom`, so the
// city never imports SCENES), drawn under EmbeddedRoom so it leaves the
// sky, environment, mirror floor and exit pads to the city; any real light
// it still mounts is switched off before it is drawn, so the city keeps
// its light rig and its four-light cap, and its materials take the
// interior fill (rooms/shared/interiorFill.ts), which lights it by the
// city's hour instead. Which rooms mount is the camera's view
// (game/city/buildings/interiorStream.ts): the room the player is in, the
// doorway, then the storefronts whose glass it faces, nearest first within a
// cap (`ROOM_CAP`). The shells themselves are WalkInShells.tsx. The low tier
// also hides a mounted room while the camera cannot see through an opening.
import { useFrame, useThree } from "@react-three/fiber";
import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from "react";
import * as THREE from "three";
import type { RoomId } from "../../../game/core/roomTypes.ts";
import { activeWalkInDecorVenue } from "../../../game/venues/nightlife/nightLook.ts";
import { streetRoomFits } from "../../../game/city/buildings/interiorBudget.ts";
import {
  InteriorStreamer,
  ROOM_CAP,
  STREAM_MOUNT,
  type StreamView,
} from "../../../game/city/buildings/interiorStream.ts";
import {
  WALK_INS,
  walkInVenueAt,
} from "../../../game/city/buildings/walkIns.ts";
import { AssetBoundary } from "../../rooms/shared/AssetBoundary.tsx";
import { EmbeddedRoom } from "../../rooms/shared/embedded.ts";
import {
  INTERIOR_FILL,
  PLAYER_FILL,
  filled,
} from "../../rooms/shared/interiorFill.ts";
import { createStore } from "../../rooms/shared/store.ts";
import { useNight } from "../../rooms/nightlife/useNight.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { useDetail } from "../../world/quality.ts";
import { useWalkInVenue } from "../here.ts";
import { walkInVisibility } from "./walkInVisibility.ts";

// Lazy so the nightlife decor code only loads when a venue needs it.
const FestivalRoomDecor = lazy(() =>
  import("../events/FestivalDecor.tsx").then((m) => ({
    default: m.FestivalRoomDecor,
  })),
);

const NightDecor = lazy(() =>
  import("../../rooms/nightlife/NightDecor.tsx").then((m) => ({
    default: m.NightDecor,
  })),
);

/** The venues whose rooms have loaded and are drawn right now; WalkInShells
 * hides their furnishing proxies (RoomReady). */
export const mountedInteriors = createStore<{ venues: readonly RoomId[] }>({
  venues: [],
});

/** `?interiors=0` leaves the shells empty, to compare budgets. */
const NO_INTERIORS =
  new URLSearchParams(location.search).get("interiors") === "0";

/** Higher tiers mount a storefront's room from this far (meters); the low
 * tier uses STREAM_MOUNT. */
const HIGH_REACH = 40;

/** Frames between picks (which rooms to mount): a walk covers well under a meter between them. */
const PICK_EVERY = 12;

/** A turn of more than about 10 degrees since the last pick picks at once. */
const TURN_COS = Math.cos((10 * Math.PI) / 180);

/**
 * The room's contents a touch inside the shell (0.4% smaller across the
 * floor), so its wall boxes' outer faces clear the facade planes they
 * would otherwise share; seats and NPCs move by under 3 cm.
 */
const INSET: readonly [number, number, number] = [0.996, 1, 0.996];

/** Type guard: whether a value is a material (a mesh's `material` may also be an array). */
function isMaterial(m: unknown): m is THREE.Material {
  return m instanceof THREE.Material;
}

/**
 * A mesh walker that swaps each lit material for its copy filled by
 * `fill` (rooms/shared/interiorFill.ts). Copies are cached per original, so
 * a material is copied and compiled once; `ready` holds the copies and the
 * originals left alone (lamps, signs, unlit), so none is looked at twice
 * and the per-frame walk allocates nothing once all are in place. A
 * material swapped in later (a model that finished loading, a new outfit)
 * is caught on the next walk.
 */
function filler(fill: THREE.IUniform<THREE.Color>) {
  const copies = new WeakMap<THREE.Material, THREE.Material | null>();
  const ready = new WeakSet<THREE.Material>();
  const fillOf = (m: THREE.Material): THREE.Material => {
    if (ready.has(m)) return m;
    let copy = copies.get(m);
    if (copy === undefined) {
      copy = filled(m, fill);
      copies.set(m, copy);
      ready.add(copy ?? m);
    }
    return copy ?? m;
  };
  return (o: THREE.Object3D): void => {
    if (!(o instanceof THREE.Mesh)) return;
    const m: unknown = o.material;
    if (isMaterial(m)) {
      if (!ready.has(m)) o.material = fillOf(m);
      return;
    }
    if (!Array.isArray(m)) return;
    const list: unknown[] = m;
    let fresh = false;
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      if (!isMaterial(x)) return;
      if (!ready.has(x)) fresh = true;
    }
    if (fresh) o.material = list.filter(isMaterial).map(fillOf);
  };
}

/** Material fillers: room fill for the interior, player fill for avatars. */
const fillRoom = filler(INTERIOR_FILL);
const fillPlayer = filler(PLAYER_FILL);

/** Readies one object of a room for the city: a light is switched off (the
 * city keeps its rig), a mesh takes the interior fill. */
function prepare(o: THREE.Object3D): void {
  if (o instanceof THREE.Light) o.visible = false;
  else fillRoom(o);
}

/** Half the camera's diagonal field of view, radians (a safe cone for any
 * aspect ratio); a non-perspective camera sees everything. */
function halfDiagonalFov(camera: THREE.Camera): number {
  if (!(camera instanceof THREE.PerspectiveCamera)) return Math.PI;
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  return Math.atan(t * Math.hypot(1, camera.aspect));
}

/**
 * Rendered inside a room's Suspense boundary, so its effect runs only once
 * the room's contents have loaded: it tells `mountedInteriors` the room is
 * drawn, and only then does WalkInShells hide the venue's furnishing proxy.
 * A room still loading, or one that failed, leaves the proxy up.
 */
function RoomReady({ venue }: { venue: RoomId }): null {
  useEffect(() => {
    const others = () =>
      mountedInteriors.get().venues.filter((v) => v !== venue);
    mountedInteriors.set({ venues: [...others(), venue] });
    return () => mountedInteriors.set({ venues: others() });
  }, [venue]);
  return null;
}

/** Mounts a walk-in venue's weekly-night decor in room-local coordinates
 * while the player stands inside it and its night allows indoor decor. Its
 * own Suspense boundary keeps loading decor from hiding the room. */
function WalkInNightDecor({
  venue,
  insideVenue,
  ceiling,
}: {
  venue: RoomId;
  insideVenue: RoomId | null;
  ceiling: number;
}): JSX.Element | null {
  const night = useNight(venue);
  const target = activeWalkInDecorVenue(venue, insideVenue, night?.decor);
  if (!target) return null;
  return (
    <AssetBoundary>
      <Suspense fallback={null}>
        <NightDecor room={target} ceiling={ceiling} />
      </Suspense>
    </AssetBoundary>
  );
}

/** One venue's room at its placement, readied for the city each frame. */
function Interior({
  venue,
  insideVenue,
  children,
}: {
  venue: RoomId;
  insideVenue: RoomId | null;
  children: ReactNode;
}): JSX.Element | null {
  const group = useRef<THREE.Group>(null);
  const w = WALK_INS.find((p) => p.venue === venue);
  // Prepare even hidden rooms so LateWarmup can compile their filled materials.
  useFrame(() => group.current?.traverse(prepare));
  if (!w) return null;
  return (
    <group
      ref={group}
      name={`walk-in-${venue}`}
      position={[...w.floor.origin]}
      rotation-y={w.floor.yaw}
      scale={[...INSET]}
    >
      <AssetBoundary>
        <Suspense fallback={null}>
          {children}
          <RoomReady venue={venue} />
        </Suspense>
      </AssetBoundary>
      <Suspense fallback={null}>
        <FestivalRoomDecor room={venue} />
      </Suspense>
      {insideVenue === venue && (
        <WalkInNightDecor
          venue={venue}
          insideVenue={insideVenue}
          ceiling={w.shell.height}
        />
      )}
    </group>
  );
}

/**
 * The walk-in rooms the camera can plausibly see (at most `ROOM_CAP`: fewer on
 * the low tier). `renderRoom` supplies each venue's room component. Sets canvas
 * `data-interiors` to the mounted venue ids for tests.
 */
export function WalkInInteriors({
  player,
  renderRoom,
}: {
  player: Player;
  renderRoom: (venue: RoomId) => ReactNode;
}): JSX.Element {
  const tier = useDetail();
  const insideVenue = useWalkInVenue();
  const max = NO_INTERIORS ? 0 : tier === "low" ? ROOM_CAP.low : ROOM_CAP.high;
  const [venues, setVenues] = useState<readonly RoomId[]>([]);
  const frame = useRef(0);
  // on the low tier only rooms that fit the frame mount for a view from the
  // street; the others keep their proxy (game/city/buildings/interiorBudget.ts)
  const streamer = useMemo(
    () =>
      new InteriorStreamer(WALK_INS, tier === "low" ? streetRoomFits : null),
    [tier],
  );
  const view = useRef<StreamView>({
    x: 0,
    y: 0,
    z: 0,
    fx: 0,
    fy: 0,
    fz: 1,
    halfFov: 1,
  });
  const scratch = useMemo(() => new THREE.Vector3(), []);
  const feet = useRef<[number, number]>([0, 0]);
  const camera = useThree((state) => state.camera);
  const canvas = useThree((state) => state.gl.domElement);
  const scene = useThree((state) => state.scene);
  const rooms = useRef<THREE.Group>(null);
  const doll = useRef<THREE.Object3D | null>(null);
  const visible = useMemo(
    () =>
      new Map(WALK_INS.map((w) => [`walk-in-${w.venue}`, walkInVisibility(w)])),
    [],
  );
  useLayoutEffect(() => {
    if (tier !== "low" || !rooms.current) return;
    const root = rooms.current;
    const previous = scene.onBeforeRender;
    // Three calls this with the final camera before collecting renderable
    // objects. A camera cut can reveal the room on that same draw.
    const cull: typeof previous = (
      renderer,
      renderedScene,
      camera,
      target,
      material,
      group,
    ) => {
      previous.call(
        scene,
        renderer,
        renderedScene,
        camera,
        target,
        material,
        group,
      );
      for (const room of root.children) {
        room.visible = visible.get(room.name)?.(camera) ?? true;
      }
    };
    scene.onBeforeRender = cull;
    return () => {
      if (scene.onBeforeRender === cull) scene.onBeforeRender = previous;
      for (const room of root.children) room.visible = true;
    };
  }, [scene, tier, visible]);
  useEffect(
    () => () => {
      mountedInteriors.set({ venues: [] });
      canvas.dataset.interiors = "";
      PLAYER_FILL.value.setRGB(0, 0, 0);
    },
    [canvas],
  );
  useFrame((state) => {
    // inside a walk-in venue the player takes its fill too, so the doll is no
    // silhouette against a lit room; on the street, none
    const inside =
      walkInVenueAt(player.pos.x, player.pos.z) !== null && !NO_INTERIORS;
    if (inside) PLAYER_FILL.value.copy(INTERIOR_FILL.value);
    else PLAYER_FILL.value.setRGB(0, 0, 0);
    // a quick turn toward a storefront picks at once instead of waiting for
    // the next sample; `view` still holds the last pick's forward
    camera.getWorldDirection(scratch);
    const last = view.current;
    const turned =
      scratch.x * last.fx + scratch.y * last.fy + scratch.z * last.fz <
      TURN_COS;
    if (!turned && frame.current++ % PICK_EVERY) return;
    if (!doll.current?.parent)
      doll.current = scene.getObjectByName("player-doll") ?? null;
    doll.current?.traverse(fillPlayer);
    camera.getWorldPosition(scratch);
    const v = view.current;
    v.x = scratch.x;
    v.y = scratch.y;
    v.z = scratch.z;
    camera.getWorldDirection(scratch);
    v.fx = scratch.x;
    v.fy = scratch.y;
    v.fz = scratch.z;
    v.halfFov = halfDiagonalFov(camera);
    feet.current[0] = player.pos.x;
    feet.current[1] = player.pos.z;
    const next = streamer.update(
      v,
      feet.current,
      state.clock.elapsedTime,
      max,
      // the low tier pays for a room only up close
      tier === "low" ? STREAM_MOUNT : HIGH_REACH,
    );
    if (next === venues) return;
    setVenues(next);
    // tests read which rooms are mounted (data-interiors)
    canvas.dataset.interiors = next.join(",");
  });
  return (
    <EmbeddedRoom.Provider value>
      <group ref={rooms}>
        {venues.map((venue) => (
          <Interior key={venue} venue={venue} insideVenue={insideVenue}>
            {renderRoom(venue)}
          </Interior>
        ))}
      </group>
    </EmbeddedRoom.Provider>
  );
}
