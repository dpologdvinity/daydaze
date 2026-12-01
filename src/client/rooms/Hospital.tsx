// Daydaze Hospital: a calm recovery room with a city exit.
import { Suspense } from "react";
import { Text } from "@react-three/drei";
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
        color="#e5eeee"
        texture={{ id: "floor_tiles_06", scale: 0.6 }}
        low={{ metalness: 0, roughness: 0.8 }}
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
      {/* Soft teal paneling, warm trim and a reception sign give the room a
          recognizable identity while leaving the center clear to walk. */}
      <mesh position={[0, 0.65, -3.77]}>
        <boxGeometry args={[12, 1.3, 0.08]} />
        <meshStandardMaterial color="#70aaa3" />
      </mesh>
      <mesh position={[0, 1.32, -3.7]}>
        <boxGeometry args={[12, 0.06, 0.08]} />
        <meshStandardMaterial color="#e0bd77" metalness={0.35} />
      </mesh>
      <mesh position={[2.8, 2.25, -3.7]}>
        <boxGeometry args={[4.5, 0.75, 0.1]} />
        <meshStandardMaterial color="#236a68" />
      </mesh>
      <Text
        position={[2.8, 2.25, -3.63]}
        fontSize={0.3}
        color="#fff4d9"
        anchorX="center"
        anchorY="middle"
      >
        DAYDAZE CARE
      </Text>
      <mesh position={[-3.1, 2.2, -3.7]}>
        <boxGeometry args={[3.5, 1, 0.08]} />
        <meshStandardMaterial color="#c3e4db" />
      </mesh>
      <mesh position={[-3.1, 2.2, -3.63]}>
        <boxGeometry args={[0.16, 0.58, 0.05]} />
        <meshStandardMaterial color="#3c9990" />
      </mesh>
      <mesh position={[-3.1, 2.2, -3.62]}>
        <boxGeometry args={[0.58, 0.16, 0.05]} />
        <meshStandardMaterial color="#3c9990" />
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
          model="nightstand"
          dir="home"
          width={0.65}
          depth={0.65}
          height={0.6}
          position={[-4.3, 0, -2.9]}
        />
        <Prop
          model="lamp-desk"
          dir="home"
          width={0.35}
          depth={0.35}
          height={0.48}
          position={[-4.3, 0.6, -2.9]}
        />
        <Prop
          model="curtains"
          dir="home"
          width={1.8}
          depth={0.2}
          height={2.5}
          position={[-5.8, 0, -2.1]}
          yaw={Math.PI / 2}
        />
        <Prop
          model="sofa-small"
          dir="home"
          width={1.8}
          depth={0.8}
          height={0.9}
          position={[4.8, 0, 1]}
          yaw={-Math.PI / 2}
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
