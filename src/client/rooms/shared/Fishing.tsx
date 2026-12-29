// Fishing presentation shared by every fishing spot (marina, boardwalk pier,
// farm pond, forest creek, open water; see FISHING_SPOTS in
// `src/game/minigames/fishing.ts`). The rules and the session (power, cast,
// bite, reel) live in `../water/marina/session.ts`; this file draws the rod,
// reel, line and bobber, stands the player at the spot, plays her cast clip and
// holds the camera over her shoulder. Positions are meters in room space; a
// spot's `dir` is the sign of the z axis toward the water (+1 is south, -1 is
// north) and its `yaw` turns her to face it.
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  FISHING_SPOTS,
  type FishingSpotId,
} from "../../../game/minigames/fishing.ts";
import type { FishKind } from "../../../game/venues/outdoors/creatures.ts";
import { Creature } from "../../creatures/Creature.tsx";
import { useReducedMotion } from "../../motion.ts";
import { placePlayer, type Player } from "../../world/PlayerController.tsx";
import { cameraHold } from "../../world/cameraHold.ts";
import { FLIGHT, fishing, leave, tick } from "../water/marina/session.ts";
import { useGameClip } from "./game3d/gameClip.ts";
import { useEndOnUnmount } from "./useNow.ts";
import { hdr } from "./materials.ts";
import { HobbyProp } from "./HobbyProp.tsx";

/**
 * Which creature model swims up for a landed species, by the species name the
 * session reports. A species missing here falls back to `fish1` below.
 */
const CATCH_MODELS: Record<string, FishKind> = {
  Sardine: "fish1",
  Mackerel: "fish2",
  "Sea bass": "fish3",
  "Red snapper": "cute-goldfish",
  Yellowtail: "cute-yellowtang",
  "Sunset marlin": "fish3",
  Minnow: "cute-tetra",
  Bluegill: "cute-cardinalfish",
  "Pond perch": "fish1",
  "Mud carp": "cute-koi",
  "Golden koi": "cute-goldfish",
  "Brook trout": "fish2",
  "Rainbow trout": "fish1",
  "Smallmouth bass": "fish3",
  "Silver salmon": "fish2",
  Pike: "fish3",
  Kingfish: "fish2",
  "Giant trevally": "fish1",
  "Bluefin tuna": "fish3",
};

/**
 * The fishing rod in its holder at the spot, the line and the bobber, and the
 * camera over your shoulder while you fish. Only reacts while the session is
 * for this `spot`; otherwise the bobber and line stay hidden. `player` is the
 * live player whose `seat` this pins for the duration of a cast.
 */
export function Fishing({
  player,
  spot,
}: {
  player: Player;
  spot: FishingSpotId;
}) {
  const spotDef = FISHING_SPOTS[spot];
  // [x, z] of the stand-here spot; the rod and reel are offset from it, and the
  // bobber lands 0.7 m to its +x side
  const FISH_SPOT = spotDef.position;
  const dir = spotDef.dir;
  const WATER_Y = spotDef.waterY;
  const calm = useReducedMotion();
  const state = fishing.use();
  const clip =
    state.phase === "off" || state.phase === "over" || state.spot !== spot
      ? null
      : state.phase === "flying" || state.phase === "result"
        ? "fishing-cast"
        : "fishing-idle";
  useGameClip("fishing", clip);
  const camera = useThree((st) => st.camera);
  const bobber = useRef<THREE.Group>(null);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  // the rod tip, 2.4 m up and 1.9 m out toward the water: where the line starts
  const tip = useMemo(
    () => new THREE.Vector3(FISH_SPOT[0] + 0.7, 2.4, FISH_SPOT[1] + dir * 1.9),
    [FISH_SPOT, dir],
  );
  // Two points: the tip and (rewritten every frame) the bobber. The geometry is
  // not disposed and its bounding sphere is never refreshed.
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([tip, tip]);
    const l = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({
        color: "#e8f4ff",
        transparent: true,
        opacity: 0.7,
      }),
    );
    // Vertices are rewritten in place each frame; skip stale sphere culling.
    l.frustumCulled = false;
    return l;
  }, [tip]);
  useEffect(
    () => () => {
      line.geometry.dispose();
      line.material.dispose();
    },
    [line],
  );
  const seat = useRef<Player["seat"]>(null);
  // Ends the trip only when the scene is really gone: dev StrictMode re-runs
  // effects when Suspense reveals the room again after a slow load, and a plain
  // cleanup then wiped a cast made in between (#1169).
  const end = useCallback(() => {
    leave();
    if (player.seat === seat.current) player.seat = null;
    if (cameraHold.by === "fishing") cameraHold.by = null;
  }, [player]);
  useEndOnUnmount(end, fishing);
  useFrame(({ clock }, dt) => {
    const now = performance.now();
    tick(now);
    const s = fishing.get();
    if (s.phase !== "off" && s.spot === spot) cameraHold.by = "fishing";
    else if (cameraHold.by === "fishing") cameraHold.by = null;
    const b = bobber.current;
    if (!b) return;
    if (s.phase === "off" || s.spot !== spot) {
      if (seat.current && player.seat === seat.current) {
        player.seat = null;
        seat.current = null;
        placePlayer(player, FISH_SPOT[0], FISH_SPOT[1]);
      }
      b.visible = false;
      line.visible = false;
      return;
    }
    // stand her at the fishing spot, facing the water
    // eslint-disable-next-line no-restricted-syntax -- one-time lazy init of the player's seat, not per frame
    if (!seat.current) seat.current = { position: new THREE.Vector3(), yaw: 0 };
    player.seat = seat.current;
    player.seat.position.set(FISH_SPOT[0], 0.02, FISH_SPOT[1]);
    player.seat.yaw = spotDef.yaw;
    player.seat.sit = false;
    // the bobber's resting z: `s.distance` meters from the spot toward the water
    const out = FISH_SPOT[1] + dir * s.distance;
    const landingX = FISH_SPOT[0] + 0.7;
    const t = clock.elapsedTime;
    const cast = s.phase !== "power" && s.phase !== "over";
    b.visible = cast;
    line.visible = cast;
    if (s.phase === "flying") {
      // an arc: straight-line blend tip to landing, plus a 3 m sine hump
      const f = Math.min(1, (now - s.since) / (FLIGHT * 1000));
      b.position.set(
        tip.x + (landingX - tip.x) * f,
        tip.y + Math.sin(f * Math.PI) * 3 + (WATER_Y - tip.y) * f,
        tip.z + (out - tip.z) * f,
      );
    } else {
      // a bite jitters the bobber under (skipped for reduced motion); else a
      // slow bob of 3 cm
      const under = s.phase === "bite" && !calm;
      b.position.set(
        landingX,
        WATER_Y +
          (under ? -0.08 + Math.sin(t * 30) * 0.05 : Math.sin(t * 2) * 0.03),
        out,
      );
    }
    const pos = line.geometry.attributes.position;
    pos.setXYZ(1, b.position.x, b.position.y, b.position.z);
    pos.needsUpdate = true;
    // the camera sits behind her (away from the water), up high, and looks out
    // over the water; it eases there unless reduced motion is on
    eye.set(FISH_SPOT[0] + 1.6, 3.2, FISH_SPOT[1] - dir * 4.2);
    look.set(
      FISH_SPOT[0],
      WATER_Y,
      FISH_SPOT[1] + dir * (8 + s.distance * 0.3),
    );
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * 2.5));
    camera.lookAt(look);
  });
  return (
    <>
      {/* its own boundary: a species not caught yet loads its model, and
          that must not suspend (blank) the whole room meanwhile */}
      {state.phase === "result" && state.last?.outcome === "landed" && (
        <Suspense fallback={null}>
          <Creature
            kind={CATCH_MODELS[state.last.species] ?? "fish1"}
            scale={2}
            drive={(_dt, p) => {
              p.x = FISH_SPOT[0] + 0.8;
              p.y = 1.3;
              p.z = FISH_SPOT[1] + dir * 2;
              p.yaw = Math.PI / 2;
              p.clip = "swim";
            }}
          />
        </Suspense>
      )}
      <mesh
        position={[
          (FISH_SPOT[0] + 0.55 + tip.x) / 2,
          1.6,
          (FISH_SPOT[1] + dir * 0.3 + tip.z) / 2,
        ]}
        rotation-x={dir * 0.7}
      >
        <cylinderGeometry args={[0.012, 0.025, 2.2, 6]} />
        <meshStandardMaterial color="#1c1c2a" />
      </mesh>
      <HobbyProp
        model="reel"
        position={[FISH_SPOT[0] + 0.58, 1.1, FISH_SPOT[1] + dir * 0.72]}
        yaw={Math.PI / 2}
      />
      <primitive object={line} />
      <group ref={bobber} visible={false}>
        {state.spot === spot && state.phase !== "off" && (
          <HobbyProp
            model="bobber"
            size={0.15}
            position={[0, -0.065, 0]}
            fallback={
              <mesh>
                <sphereGeometry args={[0.07, 10, 8]} />
                <meshBasicMaterial
                  color={hdr("#ff2f4f", 1.6)}
                  toneMapped={false}
                />
              </mesh>
            }
          />
        )}
      </group>
    </>
  );
}
