// Daydaze Hospital: a calm recovery room with a city exit.
import { Suspense } from "react";
import { Prop } from "./shared/Prop.tsx";
import { ROOMS } from "../../game/rooms.ts";
import { Floor, type PickHandler } from "./shared/Floor.tsx";
import { PortalPads } from "./shared/PortalPads.tsx";

export function Hospital({ onPick }: { onPick: PickHandler }) {
  return (
    <>
      <color attach="background" args={["#e5f5f2"]} />
      <hemisphereLight args={["#ffffff", "#bdd9d6", 1.4]} />
      <Floor
        width={12}
        depth={8}
        center={[0, 0]}
        color="#dbeae6"
        onPick={onPick}
      />
      <PortalPads room={ROOMS.hospital} color="#38b6ab" />
      <mesh position={[0, 1.5, -3.9]}>
        <boxGeometry args={[12, 3, 0.2]} />
        <meshStandardMaterial color="#b7dad6" />
      </mesh>
      <mesh position={[-6, 1.5, 0]}>
        <boxGeometry args={[0.2, 3, 8]} />
        <meshStandardMaterial color="#d8efeb" />
      </mesh>
      <mesh position={[6, 1.5, 0]}>
        <boxGeometry args={[0.2, 3, 8]} />
        <meshStandardMaterial color="#d8efeb" />
      </mesh>
      <Suspense fallback={null}>
        <Prop
          model="bed-single"
          dir="home"
          width={1.3}
          depth={2.2}
          height={0.9}
          position={[-3, 0, -2]}
        />
        <Prop
          model="desk"
          dir="home"
          width={2}
          depth={0.9}
          height={0.9}
          position={[3, 0, -2.7]}
        />
        <Prop
          model="office-chair"
          dir="home"
          width={0.8}
          depth={0.8}
          height={1}
          position={[3, 0, -1.5]}
        />
        <Prop
          model="plant-tall"
          dir="home"
          width={0.8}
          depth={0.8}
          height={1.8}
          position={[5, 0, -3]}
        />
      </Suspense>
    </>
  );
}
