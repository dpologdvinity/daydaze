// Glitter Gloves Boxing: a walk-in training gym. The ring, gloves and heavy
// bags are downloaded, credited assets, fitted to the city's ground floor.
import { Suspense } from "react";
import { BOXING_OPPONENT } from "../../game/fight/boxingGym.ts";
import { Doll } from "../avatar/Doll.tsx";
import { DEFAULT_LOOK } from "../../game/look.ts";
import { Floor, type PickHandler } from "./shared/Floor.tsx";
import { DetailSet } from "./shared/DetailSet.tsx";
import { ShopSet } from "./real/ShopSet.tsx";
import { useEmbedded } from "./shared/embedded.ts";
import { PortalPads } from "./shared/PortalPads.tsx";
import { ROOMS } from "../../game/rooms.ts";

const TRAINER_LOOK = { ...DEFAULT_LOOK, outfitColor: "#2d3044" };

const BAGS = [
  [-5.5, 0, -3, 0],
  [-5.5, 0, 0, 0],
  [5.5, 0, -3, Math.PI],
  [5.5, 0, 0, Math.PI],
] as const;

export function BoxingGym({ onPick }: { onPick: PickHandler }) {
  const embedded = useEmbedded();
  return (
    <>
      {!embedded && (
        <>
          <color attach="background" args={["#171a29"]} />
          <hemisphereLight args={["#fff0e5", "#4c5271", 2]} />
        </>
      )}
      <Floor
        width={13.4}
        depth={11.4}
        center={[0, 0]}
        color="#282b37"
        texture={{ id: "rubber_tiles", scale: 1 }}
        roughness={0.88}
        onPick={onPick}
      />
      <ShopSet
        dir="boxing"
        model="boxing-ring"
        width={6.8}
        depth={6.8}
        height={3}
        // The imported platform is 0.875 m tall. Recess the base so its
        // mat is just above the same floor the fighters walk on.
        at={[[0, -0.86, 0, 0]]}
      />
      <DetailSet
        dir="boxing"
        model="punching-bag"
        width={1.2}
        depth={1.2}
        height={2.1}
        at={BAGS}
      />
      <DetailSet
        dir="boxing"
        model="boxing-gloves"
        width={0.22}
        depth={0.22}
        height={0.28}
        at={[
          [5.4, 0.8, 2, 0],
          [5.7, 0.8, 2, Math.PI],
        ]}
      />
      <ShopSet
        dir="shops"
        model="painted_wooden_bench"
        width={1.4}
        depth={0.5}
        height={0.55}
        at={[
          [5.5, 0, 2, Math.PI / 2],
          [-5.5, 0, 2, Math.PI / 2],
        ]}
      />
      <Suspense fallback={null}>
        <Doll
          look={TRAINER_LOOK}
          position={[BOXING_OPPONENT[0], 0, BOXING_OPPONENT[1]]}
          mood="dance"
          dance="fight-stance"
          boxing
          seed={721}
        />
      </Suspense>
      {!embedded && <PortalPads room={ROOMS["boxing-gym"]} color="#e77c96" />}
    </>
  );
}
