// Clay Day, a Brooklyn pottery studio: white plaster over sealed concrete,
// wheels and drying racks, a kiln and a glaze bar, shelves of bisque ware. The
// static fit-out is one merged group (`./pottery/shop.ts`); the pots are
// `PotMesh`. The room is the mini-game scene for `./pottery/PotteryPanel.tsx`:
// the shared `pottery` session drives which stage the working pot is in (on
// the middle wheel, the glaze bar or the kiln) and seats the player at the
// wheel while she throws. Frame: x -6..6 (+x east), z -5..5 (+z south, the
// front); the back wall is at z -5, the kiln and glaze bar on the east side.
import { Suspense, useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { DEFAULT_LOOK } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import {
  freshClay,
  scorePot,
  GLAZES,
} from "../../../game/minigames/pottery.ts";
import { isMesh } from "../../world/guards.ts";
import { disposeGroup, DOWN } from "../shops/food/real/kit.ts";
import { ShopSet } from "../real/ShopSet.tsx";
import { H, buildPotteryShop, ceilingMaterial } from "./pottery/shop.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop } from "../shared/Prop.tsx";
import { NeonText, MARQUEE } from "../shared/Neon.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { CraftDisplay } from "../home/crafting/CraftDisplay.tsx";
import { PotMesh } from "./pottery/PotMesh.tsx";
import { wheelSeatWorld } from "./pottery/seat.ts";
import { pottery } from "./pottery/session.ts";
import {
  DryingShelf,
  Kiln,
  WHEEL_HEAD_TOP,
  Wheel,
} from "./pottery/PotteryProps.tsx";
import { useEmbedded } from "../shared/embedded.ts";

/** A fresh default clay shared by every decorative pot (never mutated). */
const CLAY = freshClay();
/** Bisque tones for the unglazed ware drying on the shelves. */
const DRYING = ["#c99b73", "#ad765c", "#d6b08c"] as const;
/** x of the wheels where the two seated regulars (Remy and June) work. */
const REGULARS = [-4, 3] as const;
/** Bisque vases and clay planters on the back-wall shelf, as [x, y, z, yaw];
 * the shelf top is at y 2.375. */
const VASES_LOW = [-5.2, -3.6, -2.0, -0.4].map(
  (x) => [x, 2.375, -4.85, 0.3] as const,
);
const PLANTERS = [-4.4, -2.8, -1.2].map((x) => [x, 2.375, -4.85, 0] as const);

/**
 * The Clay Day room. `onPick` is the floor-click handler; `player` is seated
 * at the wheel (via `player.seat`) while the session phase is "throw".
 */
export function Pottery({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}) {
  // inside its city building the NPC would greet from down the street
  const embedded = useEmbedded();
  const state = pottery.use();
  // The static fit-out plus a ceiling plane, built once; disposed on unmount.
  const built = useMemo(() => {
    const group = buildPotteryShop();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, H, 0);
    // matches the studio footprint (12 x 10 m)
    ceiling.scale.set(12, 1, 10);
    ceiling.raycast = () => {};
    group.add(ceiling);
    return { group, ceilingMat };
  }, []);
  useEffect(
    () => () => {
      disposeGroup(built.group);
      built.ceilingMat.dispose();
    },
    [built],
  );
  // `invalidate` asks the canvas for a frame when the scene is on demand.
  const { gl, invalidate } = useThree();
  // An empty group at the room origin, used only for its world matrix (the
  // room may stand placed and turned inside the city).
  const room = useRef<THREE.Group>(null);
  // The seat handed to the player controller: world position and yaw are
  // refreshed from the room matrix each time throwing begins.
  const seat = useMemo(
    () => ({
      position: new THREE.Vector3(),
      yaw: 0,
      sit: true,
    }),
    [],
  );
  const throwing = state.phase === "throw";
  // A collapsed pot is drawn squashed flat (see the working pot below).
  const collapsed = scorePot(state.clay, state.target).collapsed;
  useEffect(() => {
    if (!throwing) return;
    const g = room.current;
    if (!g) return;
    g.updateWorldMatrix(true, false);
    // sit her at the stool and release any walk target
    seat.yaw = wheelSeatWorld(g.matrixWorld, seat.position).yaw;
    player.walk.target = null;
    player.seat = seat;
    player.sitting = false;
    // read by the browser tests to know she is seated
    gl.domElement.dataset.potterySeated = "true";
    invalidate();
    return () => {
      if (player.seat === seat) player.seat = null;
      delete gl.domElement.dataset.potterySeated;
      invalidate();
    };
  }, [throwing, player, seat, gl, invalidate]);
  useEffect(() => {
    invalidate();
  }, [state, invalidate]);
  // leaving the room abandons the session
  useEffect(() => () => pottery.set({ phase: "idle", pendingPot: null }), []);
  return (
    <>
      <group ref={room} />
      <color attach="background" args={["#392d29"]} />
      <hemisphereLight args={["#fff2d4", "#8f7e70", 2.4]} />
      <directionalLight position={[2, 6, 4]} color="#ffdda9" intensity={2} />
      <pointLight
        position={[-4, 3, -2]}
        color="#ffd3a2"
        intensity={8}
        distance={12}
      />
      <Floor
        width={12}
        depth={10}
        center={[0, 0]}
        color="#e2dacd"
        texture={{ id: "brushed_concrete", scale: 0.6 }}
        matte
        roughness={0.7}
        low={{ metalness: 0, roughness: 0.7 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.pottery} color="#e9c999" />
      <primitive object={built.group} />
      <ShopSet
        model="ceramic_vase_01"
        width={0.26}
        depth={0.26}
        height={0.4}
        at={VASES_LOW}
      />
      <ShopSet
        model="planter_pot_clay"
        width={0.3}
        depth={0.3}
        height={0.26}
        at={PLANTERS}
      />
      <NeonText
        text="CLAY DAY"
        font={MARQUEE}
        color="#ffe3bb"
        width={4.1}
        position={[-1.1, 3.12, -4.89]}
        k={0.5}
      />
      <NeonText
        text="slow hands • good company"
        font={MARQUEE}
        color="#779e8b"
        width={3.6}
        position={[-1.1, 2.92, -4.88]}
        k={0.2}
      />
      <Suspense fallback={null}>
        <PropsReady />
        {[-4, 0, 3].map((x) => (
          <group key={x}>
            <Wheel position={[x, 0, -1.8]} />
            <Prop
              model="stool"
              dir="home"
              width={0.6}
              depth={0.6}
              height={0.55}
              position={[x, 0, -0.45]}
            />
          </group>
        ))}
        {[-4.6, -2, 0.6].map((x, s) => (
          <group key={x}>
            <DryingShelf position={[x, 0, -4.45]} />
            {[0.58, 1.18, 1.78].map((y, i) => (
              <group
                key={y}
                position={[x + (i % 2 ? 0.45 : -0.45), y, -4.3]}
                scale={0.32}
              >
                <PotMesh clay={CLAY} color={DRYING[(i + s) % 3]} spin={false} />
              </group>
            ))}
          </group>
        ))}
        <Kiln position={[4.8, 0, -4]} firing={state.phase === "firing"} />
        <Prop
          model="desk"
          dir="home"
          width={2.1}
          depth={1}
          height={0.9}
          position={[4.8, 0, 1.1]}
          yaw={-Math.PI / 2}
        />
        {GLAZES.map((glaze, i) => (
          <group
            key={glaze.color}
            position={[4.8, 0.9, 0.45 + i * 0.28]}
            scale={0.13}
          >
            <PotMesh clay={CLAY} color={glaze.color} />
          </group>
        ))}
        <Prop
          model="plant-tall"
          dir="home"
          width={0.85}
          depth={0.85}
          height={1.8}
          position={[-5, 0, 3.4]}
        />
        <Prop
          model="wall-shelf"
          dir="home"
          width={2}
          depth={0.4}
          height={0.3}
          position={[-5.65, 2.5, 1]}
          yaw={Math.PI / 2}
        />
        <CraftDisplay />
      </Suspense>
      <NeonText
        text={state.phase === "firing" ? "KILN • FIRING" : "THE KILN"}
        font={MARQUEE}
        color={state.phase === "firing" ? "#ff8a4a" : "#ffe0ae"}
        width={1.65}
        position={[4.8, 2.35, -4.8]}
      />
      <NeonText
        text="GLAZE BAR"
        font={MARQUEE}
        color="#acd3c0"
        width={1.6}
        position={[5.85, 2.1, 1.1]}
        rotation={[0, -Math.PI / 2, 0]}
      />
      {/* the working pot: on the middle wheel while shaping, on the glaze bar
          while glazing and in the kiln while firing */}
      <group
        position={
          state.phase === "glaze"
            ? [4.8, 0.95, 1.1]
            : state.phase === "firing"
              ? [4.8, 0.4, -4]
              : [0, WHEEL_HEAD_TOP, -1.8]
        }
        scale={[0.55, collapsed ? 0.08 : 0.55, 0.55]}
      >
        <PotMesh
          clay={state.clay}
          color={
            state.phase === "throw" || state.phase === "idle"
              ? "#c28a68"
              : state.glaze
          }
          spin={throwing}
        />
      </group>
      {REGULARS.map((x, i) => (
        <group key={x}>
          <group position={[x, WHEEL_HEAD_TOP, -1.8]} scale={0.55}>
            <PotMesh clay={CLAY} color={i ? "#c99b73" : "#ad765c"} spin />
          </group>
          <TalkingNpc
            name={i ? "June" : "Remy"}
            role="pottery-regular"
            look={{
              ...DEFAULT_LOOK,
              outfitColor: i ? "#6b7a2a" : "#b5502a",
              hairStyle: i ? "buns" : "bob",
            }}
            mood="sit"
            at={[x, 0.07, -0.45]}
            rot={Math.PI}
            seed={801 + i}
            context={{ venue: "pottery", neighborhood: "arts-district" }}
          />
        </group>
      ))}
      <TalkingNpc
        name="Mara"
        role="potter"
        look={{ ...DEFAULT_LOOK, outfitColor: "#f2e6c8", hairStyle: "buns" }}
        mood="idle"
        at={[-2.4, 0, 1]}
        rot={0.25}
        seed={803}
        greet={!embedded}
        context={{ venue: "pottery", neighborhood: "arts-district" }}
      />
    </>
  );
}

/** Marks the canvas `data-pottery="ready"` once the lazily loaded props
 * inside the surrounding Suspense have mounted (read by the browser tests). */
function PropsReady() {
  const { gl, invalidate } = useThree();
  useEffect(() => {
    gl.domElement.dataset.pottery = "ready";
    invalidate();
    return () => {
      delete gl.domElement.dataset.pottery;
    };
  }, [gl, invalidate]);
  return null;
}
