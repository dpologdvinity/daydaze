// 3D stealth layer for venue backrooms (#253): sweeping guard/bouncer vision
// cones, wall-mounted security cameras, cycling infrared lasers, keycard
// carrier rings, and the interactive vault safe. Zero real lights added and
// zero per-frame allocations inside `useFrame`. Safe for both standalone rooms
// and walk-in interiors embedded in the city (converts player.pos via worldToLocal).
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import { DEFAULT_LOOK, type Look } from "../../../game/avatar/look.ts";
import {
  GUARD_FOV_RAD,
  GUARD_RANGE_M,
  PICKPOCKET_REACH_M,
  cameraYawAt,
  canPickpocket,
  detectThreat,
  guardPoseAt,
  laserActiveAt,
  stepPickpocket,
  type CameraSpec,
  type GuardPose,
  type GuardSpec,
  type LaserSpec,
} from "../../../game/heist/stealth.ts";
import { HEIST_VENUES, type HeistRoomId } from "../../../game/heist/venues.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { useWalkInVenue } from "../../city/here.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { CrowdFigure } from "./CrowdFigure.tsx";
import { useEmbedded } from "./embedded.ts";
import {
  bankPendingLoot,
  grantKeycard,
  heistDesk,
  isSafeOnCooldown,
  openSafeModal,
  setNearSafe,
  setPickpocketHeld,
  setPickpocketPrompt,
  triggerHeistGrapple,
} from "./heistDesk.ts";
import { hdr } from "./materials.ts";

// Shared look for security guards/bouncers so outfits read clearly against club lighting.
const GUARD_LOOK: Look = {
  ...DEFAULT_LOOK,
  skin: "#8b5a3c",
  hairStyle: "crop",
  hairColor: "#141016",
  outfit: "denim-shirt",
  outfitColor: "#141824",
};

// Shared hoisted scratch objects: zero allocations inside useFrame.
const scratchPos = new THREE.Vector3();
const scratchPlayer2D: [number, number] = [0, 0];
const scratchTarget2D: [number, number] = [0, 0];
const scratchGuardPose: GuardPose = { x: 0, z: 0, yaw: 0 };

// Find the first distracted NPC or keycard-carrying guard the player can lift from.
function findPickpocketTarget(
  venue: (typeof HEIST_VENUES)[HeistRoomId],
  playerPos: readonly [number, number],
  tSec: number,
): string | null {
  for (const target of venue.distractedTargets) {
    if (
      canPickpocket(target.position, target.yaw, playerPos, PICKPOCKET_REACH_M)
    ) {
      return target.label;
    }
  }
  for (const guard of venue.guards) {
    if (!guard.carriesKeycard) continue;
    guardPoseAt(guard, tSec, scratchGuardPose);
    scratchTarget2D[0] = scratchGuardPose.x;
    scratchTarget2D[1] = scratchGuardPose.z;
    if (
      canPickpocket(
        scratchTarget2D,
        scratchGuardPose.yaw,
        playerPos,
        PICKPOCKET_REACH_M,
      )
    ) {
      return guard.label;
    }
  }
  return null;
}

// Build a flat ground-plane vision sector pointing toward +z in local space.
function coneGeometry(fovRad: number, range: number): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(
    range,
    20,
    Math.PI / 2 - fovRad / 2,
    fovRad,
  );
  geo.rotateX(-Math.PI / 2);
  // CircleGeometry's theta=PI/2 points along -z after rotateX(-PI/2); flip to +z.
  geo.rotateY(Math.PI);
  return geo;
}

/** One guard/bouncer with a dynamic ground vision cone and optional keycard ring. */
function GuardConeUnit({
  spec,
  alarm,
  showKeycardRing,
  groupRef,
  coneMatRef,
}: {
  spec: GuardSpec;
  alarm: boolean;
  showKeycardRing: boolean;
  groupRef: (el: THREE.Group | null) => void;
  coneMatRef: (el: THREE.MeshBasicMaterial | null) => void;
}): JSX.Element {
  const range = spec.range ?? GUARD_RANGE_M;
  const fov = spec.fovRad ?? GUARD_FOV_RAD;
  const coneGeo = useMemo(() => coneGeometry(fov, range), [fov, range]);
  useEffect(() => () => coneGeo.dispose(), [coneGeo]);
  return (
    <group ref={groupRef}>
      <CrowdFigure look={GUARD_LOOK} seed={901} />
      <mesh geometry={coneGeo} position-y={0.03}>
        <meshBasicMaterial
          ref={coneMatRef}
          color={alarm ? "#ff2a3c" : "#ffb020"}
          transparent
          opacity={alarm ? 0.36 : 0.2}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {showKeycardRing && (
        <mesh position-y={0.04} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.42, 0.56, 24]} />
          <meshBasicMaterial
            color={hdr("#3fe0d0", 2.0)}
            toneMapped={false}
            transparent
            opacity={0.75}
          />
        </mesh>
      )}
    </group>
  );
}

/** Wall-mounted sweeping camera body with a ground-projected vision cone. */
function SecurityCamera({
  spec,
  alarm,
  coneRef,
}: {
  spec: CameraSpec;
  alarm: boolean;
  coneRef: (el: THREE.Group | null) => void;
}): JSX.Element {
  const range = spec.range ?? GUARD_RANGE_M;
  const fov = spec.fovRad ?? GUARD_FOV_RAD;
  const coneGeo = useMemo(() => coneGeometry(fov, range), [fov, range]);
  useEffect(() => () => coneGeo.dispose(), [coneGeo]);
  return (
    <group position={[spec.position[0], 0, spec.position[1]]}>
      <group ref={coneRef}>
        <mesh position={[0, 2.45, 0.14]}>
          <boxGeometry args={[0.18, 0.12, 0.28]} />
          <meshStandardMaterial
            color="#1d2028"
            roughness={0.4}
            metalness={0.6}
          />
        </mesh>
        <mesh position={[0, 2.45, 0.29]}>
          <sphereGeometry args={[0.035, 8, 6]} />
          <meshBasicMaterial
            color={hdr(alarm ? "#ff2233" : "#ff6644", 2.2)}
            toneMapped={false}
          />
        </mesh>
        <mesh geometry={coneGeo} position-y={0.025}>
          <meshBasicMaterial
            color={alarm ? "#ff2a3c" : "#ff5a4a"}
            transparent
            opacity={alarm ? 0.34 : 0.16}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  );
}

/** Cycling infrared security laser stretched between two room-local floor points. */
function LaserBeam({
  spec,
  beamRef,
}: {
  spec: LaserSpec;
  beamRef: (el: THREE.Mesh | null) => void;
}): JSX.Element {
  const dx = spec.to[0] - spec.from[0];
  const dz = spec.to[1] - spec.from[1];
  const length = Math.hypot(dx, dz);
  const cx = (spec.from[0] + spec.to[0]) / 2;
  const cz = (spec.from[1] + spec.to[1]) / 2;
  const yaw = Math.atan2(dx, dz);
  return (
    <group>
      {/* Emitter posts */}
      <mesh position={[spec.from[0], 0.55, spec.from[1]]}>
        <cylinderGeometry args={[0.04, 0.05, 1.1, 8]} />
        <meshStandardMaterial
          color="#1f222a"
          metalness={0.7}
          roughness={0.35}
        />
      </mesh>
      <mesh position={[spec.to[0], 0.55, spec.to[1]]}>
        <cylinderGeometry args={[0.04, 0.05, 1.1, 8]} />
        <meshStandardMaterial
          color="#1f222a"
          metalness={0.7}
          roughness={0.35}
        />
      </mesh>
      <mesh
        ref={beamRef}
        position={[cx, 0.9, cz]}
        rotation={[Math.PI / 2, 0, -yaw]}
      >
        <cylinderGeometry args={[0.018, 0.018, length, 8]} />
        <meshBasicMaterial
          color={hdr("#ff1e38", 2.8)}
          toneMapped={false}
          transparent
          opacity={0.85}
        />
      </mesh>
    </group>
  );
}

/**
 * Interactive venue backroom stealth layer. Mount inside `velvet-room`,
 * `arcade-bar`, or `yacht` (inside the yacht's bobbing deck group).
 */
export function VenueHeist({
  room,
  player,
}: {
  room: HeistRoomId;
  player: Player;
}): JSX.Element {
  const venue = HEIST_VENUES[room];
  const embedded = useEmbedded();
  const activeWalkIn = useWalkInVenue();
  const { keycards, alarmRooms, crackedUntil } = heistDesk.use();
  const hasKeycard = Boolean(keycards[room]);
  const alarm = Boolean(alarmRooms[room]);
  const cracked = (crackedUntil[room] ?? 0) > Date.now();

  const rootRef = useRef<THREE.Group>(null);
  const guardRefs = useRef<(THREE.Group | null)[]>([]);
  const guardMatRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const camRefs = useRef<(THREE.Group | null)[]>([]);
  const laserRefs = useRef<(THREE.Mesh | null)[]>([]);
  const pickElapsedMs = useRef(0);
  const lastPickProgress = useRef(-1);
  const lastPickLabel = useRef("");
  const keyHeld = useRef(false);

  // Listen for hold-to-pickpocket keyboard shortcut ("E").
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "e" || e.key === "E") keyHeld.current = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "e" || e.key === "E") keyHeld.current = false;
    };
    const blur = () => {
      keyHeld.current = false;
      setPickpocketHeld(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      setNearSafe(null);
      setPickpocketPrompt(null);
      setPickpocketHeld(false);
    };
  }, []);

  useFrame(({ clock }, delta) => {
    const tSec = clock.elapsedTime;
    const tMs = tSec * 1000;
    const dtMs = Math.min(100, delta * 1000);

    // Animate guards, cameras, and lasers unconditionally so interiors look alive.
    for (let i = 0; i < venue.guards.length; i++) {
      const g = guardRefs.current[i];
      if (!g) continue;
      guardPoseAt(venue.guards[i], tSec, scratchGuardPose);
      g.position.set(scratchGuardPose.x, 0, scratchGuardPose.z);
      g.rotation.y = scratchGuardPose.yaw;
      const mat = guardMatRefs.current[i];
      if (mat) {
        mat.opacity = alarm ? 0.28 + Math.sin(tSec * 8) * 0.1 : 0.2;
      }
    }
    for (let i = 0; i < venue.cameras.length; i++) {
      const c = camRefs.current[i];
      if (c) c.rotation.y = cameraYawAt(venue.cameras[i], tSec);
    }
    for (let i = 0; i < venue.lasers.length; i++) {
      const beam = laserRefs.current[i];
      if (beam) beam.visible = laserActiveAt(venue.lasers[i], tMs);
    }

    // Embedded walk-in venues skip detection while the player is outside on the street,
    // and bank carried loot as soon as they step out past the doorway.
    if (embedded && activeWalkIn !== room) {
      const outsideDesk = heistDesk.get();
      if (outsideDesk.nearSafe === room) setNearSafe(null);
      if (lastPickLabel.current !== "") {
        pickElapsedMs.current = 0;
        lastPickProgress.current = -1;
        lastPickLabel.current = "";
        setPickpocketPrompt(null);
      }
      if (outsideDesk.pendingLoot?.room === room) bankPendingLoot(room);
      return;
    }

    const root = rootRef.current;
    if (!root) return;
    const desk = heistDesk.get();
    if (desk.grapple || desk.openSafe === room) return;

    // Convert player world coordinates into this room's local frame (zero allocation).
    scratchPos.copy(player.pos);
    root.worldToLocal(scratchPos);
    scratchPlayer2D[0] = scratchPos.x;
    scratchPlayer2D[1] = scratchPos.z;

    // Safe proximity for keyboard/HUD access button.
    const distToSafe = Math.hypot(
      scratchPlayer2D[0] - venue.safePosition[0],
      scratchPlayer2D[1] - venue.safePosition[1],
    );
    setNearSafe(distToSafe <= venue.safeInteractRadius ? room : null);

    // Keycard pickpocket behind distracted NPCs or guards carrying keycards.
    if (!desk.keycards[room]) {
      const eligibleLabel = findPickpocketTarget(venue, scratchPlayer2D, tSec);

      if (eligibleLabel) {
        const holding = keyHeld.current || desk.pickpocketHeld;
        const step = stepPickpocket(pickElapsedMs.current, dtMs, holding);
        pickElapsedMs.current = step.elapsedMs;
        if (step.lifted) {
          pickElapsedMs.current = 0;
          lastPickProgress.current = -1;
          lastPickLabel.current = "";
          grantKeycard(room);
        } else if (
          eligibleLabel !== lastPickLabel.current ||
          Math.abs(step.progress - lastPickProgress.current) >= 0.04
        ) {
          lastPickLabel.current = eligibleLabel;
          lastPickProgress.current = step.progress;
          setPickpocketPrompt({
            label: eligibleLabel,
            progress: step.progress,
          });
        }
      } else if (lastPickLabel.current !== "") {
        pickElapsedMs.current = 0;
        lastPickProgress.current = -1;
        lastPickLabel.current = "";
        setPickpocketPrompt(null);
      }
    }

    // Active stealth detection against guard cones, cameras, and energized lasers.
    const threat = detectThreat(
      venue,
      scratchPlayer2D,
      tSec,
      ROOMS[room].blockers,
    );
    if (threat) {
      triggerHeistGrapple(room, threat);
    }
  });

  const onTapSafe = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    openSafeModal(room);
  };

  const ledColor = alarm
    ? "#ff2233"
    : cracked || isSafeOnCooldown(room)
      ? "#4dff88"
      : hasKeycard
        ? "#3fe0d0"
        : "#ffb020";

  return (
    <group ref={rootRef}>
      {venue.guards.map((guard, i) => (
        <GuardConeUnit
          key={guard.id}
          spec={guard}
          alarm={alarm}
          showKeycardRing={Boolean(guard.carriesKeycard) && !hasKeycard}
          groupRef={(el) => {
            guardRefs.current[i] = el;
          }}
          coneMatRef={(el) => {
            guardMatRefs.current[i] = el;
          }}
        />
      ))}

      {venue.cameras.map((cam, i) => (
        <SecurityCamera
          key={cam.id}
          spec={cam}
          alarm={alarm}
          coneRef={(el) => {
            camRefs.current[i] = el;
          }}
        />
      ))}

      {venue.lasers.map((laser, i) => (
        <LaserBeam
          key={laser.id}
          spec={laser}
          beamRef={(el) => {
            laserRefs.current[i] = el;
          }}
        />
      ))}

      {/* Subtle teal target ring around distracted NPCs who carry a keycard */}
      {!hasKeycard &&
        venue.distractedTargets.map((t) => (
          <mesh
            key={t.id}
            position={[t.position[0], 0.04, t.position[1]]}
            rotation-x={-Math.PI / 2}
          >
            <ringGeometry args={[0.45, 0.58, 24]} />
            <meshBasicMaterial
              color={hdr("#3fe0d0", 2.0)}
              toneMapped={false}
              transparent
              opacity={0.75}
            />
          </mesh>
        ))}

      {/* Backroom safe cabinet */}
      <group
        position={[venue.safePosition[0], 0, venue.safePosition[1]]}
        rotation-y={venue.safeYaw}
        onClick={onTapSafe}
      >
        <mesh position={[0, 0.52, 0]}>
          <boxGeometry args={[0.72, 1.04, 0.62]} />
          <meshStandardMaterial
            color="#1f232c"
            metalness={0.72}
            roughness={0.35}
          />
        </mesh>
        {/* Brass tumbler dial */}
        <mesh position={[0, 0.62, 0.32]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.13, 0.13, 0.05, 16]} />
          <meshStandardMaterial
            color="#c9a24b"
            metalness={0.85}
            roughness={0.25}
          />
        </mesh>
        {/* Status LED */}
        <mesh position={[0.22, 0.88, 0.32]}>
          <sphereGeometry args={[0.035, 8, 6]} />
          <meshBasicMaterial color={hdr(ledColor, 2.4)} toneMapped={false} />
        </mesh>
        {/* Clickable floor pad around the safe */}
        <mesh position-y={0.025} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.52, 0.64, 24]} />
          <meshBasicMaterial
            color={hdr(ledColor, 1.8)}
            toneMapped={false}
            transparent
            opacity={0.7}
          />
        </mesh>
      </group>
    </group>
  );
}
