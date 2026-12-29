// The in-world half of Uptown Park's field games: the walk-up start beacon, and
// per game the checkpoint beacons, petals, memory lanterns or the chasing
// firefly. Each frame it tracks whether the player is at the start (`near`) or
// in view, and feeds the live position to `tickRound`; the HUD is
// FieldGamesPanel.tsx and the shared state fieldGamesSession.ts. Markers are
// unlit so they read at night. It also sets canvas `data-field-game` to the game
// being drawn (or "idle") for the browser tests.
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Group } from "three";
import {
  CHASE_RADIUS,
  activeFieldPoint,
  chaseAngle,
  FIELD_GATE,
  FIELD_POINTS,
  FIELD_REACH,
  foundPetal,
  type FieldPoint,
  type FieldRun,
} from "../../../game/city/park/parkGames.ts";
import { GROUND } from "../../../game/city/park/park.ts";
import { useEndOnUnmount } from "../../rooms/shared/useNow.ts";
import { driving } from "../../world/driving.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { fieldGames, leaveField, tickRound } from "./fieldGamesSession.ts";

/** Meters from `FIELD_GATE` within which a game can be started. */
const START_REACH = 4;
/** Meters within which the start beacon is drawn. */
const VIEW_REACH = 36;
/** Dash checkpoint color. */
const GOLD = "#ffd077";

/** A flat ring on the ground `FIELD_REACH` (the checkpoint radius) wide. */
function Ring({ color }: { color: string }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[FIELD_REACH - 0.14, FIELD_REACH, 24]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

/** A ring with a pole and a gem: the start (`start`, offset to the side) or a checkpoint. */
function Beacon({
  point,
  color,
  start = false,
}: {
  point: { x: number; z: number };
  color: string;
  start?: boolean;
}) {
  return (
    <group
      name={start ? "park-games-start" : "park-games-checkpoint"}
      position={[point.x, GROUND + 0.035, point.z]}
    >
      <Ring color={color} />
      <mesh position={[start ? FIELD_REACH + 0.2 : 0, start ? 0.9 : 1.3, 0]}>
        <cylinderGeometry args={[0.05, 0.08, start ? 1.8 : 2.6, 8]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh position={[start ? FIELD_REACH + 0.2 : 0, start ? 1.85 : 2.65, 0]}>
        <octahedronGeometry args={[start ? 0.52 : 0.38]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Memory-game lantern colors by marker id. */
const LANTERN_COLORS = {
  diamond: "#ff8ad9",
  cube: "#72ddff",
  prism: "#ffb265",
  orb: "#bcf878",
} as const;

/** A wireframe memory lantern at one of the four lantern points; other points draw nothing. */
function Lantern({ point }: { point: FieldPoint }) {
  const id = point.id;
  if (id !== "diamond" && id !== "cube" && id !== "prism" && id !== "orb")
    return null;
  const color = LANTERN_COLORS[id];
  return (
    <group
      name={`park-lantern-${id}`}
      position={[point.x, GROUND + 0.035, point.z]}
    >
      <Ring color={color} />
      <mesh position={[0, 1.35, 0]} rotation={[0, Math.PI / 4, 0]}>
        {id === "diamond" && <octahedronGeometry args={[0.65]} />}
        {id === "cube" && <boxGeometry args={[0.85, 0.85, 0.85]} />}
        {id === "prism" && <coneGeometry args={[0.65, 1.15, 4]} />}
        {id === "orb" && <sphereGeometry args={[0.55, 12, 8]} />}
        <meshBasicMaterial color={color} toneMapped={false} wireframe />
      </mesh>
    </group>
  );
}

/** The chase game's firefly, circling its point at `CHASE_RADIUS` (angle from the run clock). */
function Firefly({ run, point }: { run: FieldRun; point: FieldPoint }) {
  const marker = useRef<Group>(null);
  useFrame(() => {
    const angle = chaseAngle(run, performance.now());
    marker.current?.position.set(
      point.x + Math.cos(angle) * CHASE_RADIUS,
      GROUND + 0.035,
      point.z + Math.sin(angle) * CHASE_RADIUS,
    );
  });
  const color = "#cfff7a";
  return (
    <group
      ref={marker}
      name="park-firefly"
      position={[point.x, GROUND + 0.035, point.z]}
    >
      <Ring color={color} />
      <mesh position={[0, 1.6, 0]}>
        <sphereGeometry args={[0.42, 12, 8]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.6, 0]} rotation={[0, 0, Math.PI / 4]}>
        <torusGeometry args={[0.68, 0.035, 6, 24]} />
        <meshBasicMaterial color="#fff5bc" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The field-games markers for the current run (or the start beacon when idle). */
export function FieldGamesCourse({ player }: { player: Player }) {
  const { run, light, visible } = fieldGames.use();
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(
    () => () => {
      delete canvas.dataset.fieldGame;
    },
    [canvas],
  );
  // previous frame's player object and teleport counter: a change means the
  // player was moved (portal/respawn), so this frame does not count as walking
  const lastPlayer = useRef(player);
  const placeSeq = useRef(player.placeSeq);
  useEndOnUnmount(leaveField);
  useFrame(() => {
    // The mounted course has drawn a frame of this mode. Screenshot and
    // browser tests wait here instead of relying on the global frame count.
    const renderedGame = run && !run.result ? run.game : "idle";
    if (canvas.dataset.fieldGame !== renderedGame)
      canvas.dataset.fieldGame = renderedGame;
    const { x, y, z } = player.pos;
    const distanceSq = (x - FIELD_GATE.x) ** 2 + (z - FIELD_GATE.z) ** 2;
    const onFoot =
      !driving.session && !driving.passenger && !player.seat && !player.ride;
    const near =
      onFoot && Math.abs(y - GROUND) < 0.85 && distanceSq < START_REACH ** 2;
    const inView = distanceSq < VIEW_REACH ** 2;
    const current = fieldGames.get();
    if (near !== current.near || inView !== current.visible) {
      fieldGames.set({ near, visible: inView });
    }
    if (current.run && !current.run.result) {
      tickRound(
        performance.now(),
        x,
        y,
        z,
        onFoot &&
          lastPlayer.current === player &&
          placeSeq.current === player.placeSeq,
      );
    }
    lastPlayer.current = player;
    placeSeq.current = player.placeSeq;
  });

  if (!run || run.result) {
    return visible ? <Beacon point={FIELD_GATE} color="#f2a6ff" start /> : null;
  }
  if (run.game === "hunt") {
    return run.route.map((id, index) => {
      const point = FIELD_POINTS.find((candidate) => candidate.id === id);
      return point && !foundPetal(run, index) ? (
        <mesh
          key={id}
          name={`park-petal-${id}`}
          position={[point.x, GROUND + 0.65, point.z]}
          rotation={[0.25, 0, 0.4]}
        >
          <octahedronGeometry args={[0.42]} />
          <meshBasicMaterial color="#ff91d4" toneMapped={false} />
        </mesh>
      ) : null;
    });
  }
  if (run.game === "memory") {
    return (
      <>
        {run.startedAt === null && (
          <Beacon point={FIELD_GATE} color="#f2a6ff" start />
        )}
        {FIELD_POINTS.map((point) =>
          run.route.includes(point.id) ? (
            <Lantern key={point.id} point={point} />
          ) : null,
        )}
      </>
    );
  }
  const target = activeFieldPoint(run);
  if (run.game === "chase")
    return target ? <Firefly run={run} point={target} /> : null;
  const color =
    run.game === "dash" ? GOLD : light === "go" ? "#83ffad" : "#ff737f";
  return target ? <Beacon point={target} color={color} /> : null;
}
