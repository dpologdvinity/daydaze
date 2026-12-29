// Carrying small furniture in the apartment (#576): a "Pick up" chip over each
// vase, desk lamp, trash can and stool; she walks up, bends to pick it up
// (the pick-up clip), then walks with it in her hands (the carry walk, worn
// by the player controller) until a tap on the floor sets it down on that
// cell. The piece never leaves the saved layout: carrying only hides it and
// setting down is a normal `moveFurniture`. Only the owner carries, so a guest
// gets no chips and their floor taps just walk. The pure rules (which pieces
// are small, where one may be set down) are `src/game/home/carry.ts`; the
// carried piece's key lives in `./homeUses.ts` (`carrying`). Used by
// `Apartment.tsx`.
import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";
import type * as THREE from "three";
import { areaOf } from "../../../game/area.ts";
import { FURNITURE_CATALOG, type Furniture } from "../../../game/home/decor.ts";
import type { HomeSave } from "../../../game/home/home.ts";
import {
  SMALL_PIECES,
  cellAt,
  heldPiece,
  setDown,
} from "../../../game/home/carry.ts";
import { pieceKey, walkProgress } from "../../../game/home/uses.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { centerOf, HOME_ORIGIN } from "../../../game/seats.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import { showToast } from "../../food/store.ts";
import { walkTo, type Player } from "../../world/PlayerController.tsx";
import type { PickHandler } from "../shared/Floor.tsx";
import { Prop } from "../shared/Prop.tsx";
import { carrying, playClip } from "./homeUses.ts";
import { playApartmentCue } from "./apartmentAudio.ts";

/** The apartment's walkable area, for walking up to a piece or a cell. */
const AREA = areaOf(ROOMS.apartment);
/** How long the bend to pick up or set down plays, seconds. */
const BEND_SECONDS = 0.9;
/** Where the piece rides: how far in front of her (along her facing, (sin
 * yaw, cos yaw)), and how high (m). */
const HELD = { ahead: 0.38, up: 0.85 } as const;
/** The carried piece is drawn a little smaller than on the floor. */
const HELD_SCALE = 0.7;

/** What she is walking toward: a piece to pick up (`key`) or a grid cell to set
 * the carried piece on, and the floor point (`goal`, [x, z]) she must end on. */
type Errand =
  | { kind: "pick"; key: string; goal: Vec2 }
  | { kind: "down"; cell: [number, number]; goal: Vec2 };

/** The carried piece in her hands, following the player each frame (no
 * allocation: it only moves the group). `tint` is the piece's variant. */
function Held({ player, item }: { player: Player; item: Furniture }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.position.set(
      player.pos.x + Math.sin(player.yaw) * HELD.ahead,
      player.pos.y + HELD.up,
      player.pos.z + Math.cos(player.yaw) * HELD.ahead,
    );
    g.rotation.y = player.yaw;
  });
  const { width, depth, height } = FURNITURE_CATALOG[item.id];
  return (
    <group ref={group}>
      <Suspense fallback={null}>
        <Prop
          model={item.id}
          dir="home"
          width={width * HELD_SCALE}
          depth={depth * HELD_SCALE}
          height={height * HELD_SCALE}
          tint={item.variant ?? 0}
        />
      </Suspense>
    </group>
  );
}

/**
 * Wires carrying into the apartment. `onHome` is the owner's way to change the
 * layout; without it (a guest) nothing can be carried. Returns the floor
 * handler to give the floor, `scene` to render, and `hidden`, the key of the
 * piece in her hands (the room doesn't draw it on the floor).
 */
export function useCarry(
  player: Player,
  home: HomeSave,
  onHome: ((home: HomeSave) => void) | undefined,
  onPick: PickHandler,
): { onPick: PickHandler; scene: ReactNode; hidden: string | null } {
  const { key: carried } = carrying.use();
  const { gl } = useThree();
  const errand = useRef<Errand | null>(null);
  const latest = useRef({ home, onHome });
  // after commit, so a discarded render never leaves its props for the frame loop
  useLayoutEffect(() => {
    latest.current = { home, onHome };
  }, [home, onHome]);

  const owner = onHome !== undefined;
  // the piece she holds went away (removed from the panel, or a visit began):
  // put her hands down
  useEffect(() => {
    if (carried && !heldPiece(home.furniture, carried, owner))
      carrying.set({ key: null });
  }, [carried, home.furniture, owner]);
  // published for tests: the carried piece's key on the canvas
  useEffect(() => {
    if (carried) gl.domElement.dataset.carrying = carried;
    return () => {
      delete gl.domElement.dataset.carrying;
    };
  }, [carried, gl]);

  useFrame(() => {
    // published for the screenshots (`data-carry-walk`): she is on her feet
    // with her hands full
    const walking = carrying.get().key !== null && player.walk.target !== null;
    if ((gl.domElement.dataset.carryWalk === "1") !== walking) {
      if (walking) gl.domElement.dataset.carryWalk = "1";
      else delete gl.domElement.dataset.carryWalk;
    }
    const e = errand.current;
    if (!e) return;
    const progress = walkProgress(e.goal, player.walk.pos, player.walk.target);
    if (progress === "walking") return;
    errand.current = null;
    if (progress === "cancelled") return;
    const { home: now, onHome: change } = latest.current;
    if (!change) return;
    if (e.kind === "pick") {
      const item = now.furniture.find((f) => pieceKey(f) === e.key);
      if (!item || carrying.get().key) return;
      carrying.set({ key: e.key });
      playClip("pick-up", BEND_SECONDS);
      playApartmentCue("move");
      showToast(
        `You pick up the ${FURNITURE_CATALOG[item.id].name.toLowerCase()}. Tap the floor to set it down.`,
      );
      return;
    }
    const key = carrying.get().key;
    const next = key === null ? null : setDown(now.furniture, key, e.cell);
    if (next === null) {
      showToast("No room there.");
      return;
    }
    change({ ...now, furniture: next });
    carrying.set({ key: null });
    playClip("pick-up", BEND_SECONDS);
    playApartmentCue("place");
  });

  const floor: PickHandler = (point) => {
    const key = carrying.get().key;
    const cell = key === null ? null : cellAt(point);
    if (!owner || key === null || cell === null) {
      errand.current = null;
      onPick(point);
      return;
    }
    if (setDown(home.furniture, key, cell) === null) {
      showToast("No room there.");
      return;
    }
    walkTo(player, AREA, point);
    const { target } = player.walk;
    errand.current = target
      ? { kind: "down", cell, goal: [target[0], target[1]] }
      : null;
  };

  const pickUp = (item: Furniture) => () => {
    const [x, z] = centerOf(item);
    walkTo(player, AREA, [x, z]);
    const { target } = player.walk;
    errand.current = target
      ? { kind: "pick", key: pieceKey(item), goal: [target[0], target[1]] }
      : null;
  };

  const held = heldPiece(home.furniture, carried, owner);
  const scene = (
    <>
      {owner &&
        !carried &&
        home.furniture.map((item) =>
          SMALL_PIECES.includes(item.id) ? (
            <Html
              key={pieceKey(item)}
              position={[
                HOME_ORIGIN[0] + item.cell[0] + 0.5,
                FURNITURE_CATALOG[item.id].height + 0.25,
                HOME_ORIGIN[1] + item.cell[1] + 0.5,
              ]}
              center
              zIndexRange={[20, 10]}
            >
              <button
                type="button"
                className="ride-sign"
                onClick={pickUp(item)}
              >
                Pick up {FURNITURE_CATALOG[item.id].name.toLowerCase()}
              </button>
            </Html>
          ) : null,
        )}
      {held && <Held player={player} item={held} />}
    </>
  );
  return { onPick: floor, scene, hidden: held ? carried : null };
}
