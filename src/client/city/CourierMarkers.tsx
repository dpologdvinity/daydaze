// Roadside pickup markers and the active destination. Emissive materials
// keep the beacons visible at night without adding scene lights.
import { Suspense } from "react";
import { Prop } from "../rooms/shared/Prop.tsx";
import { COURIER_PHONES, COURIER_PHONE_HALF } from "../../game/city/layout.ts";
import {
  COURIER_DROPS,
  COURIER_PICKUPS,
  DROP_REACH,
} from "../../game/city/courier.ts";
import { courierDesk } from "./courierDesk.ts";

export function CourierMarkers() {
  const { run } = courierDesk.use();
  const contacts = run ? [COURIER_DROPS[run.drop]] : COURIER_PICKUPS;
  const color = run ? "#64ffe0" : "#e6b45f";
  return (
    <>
      <Suspense fallback={null}>
        {COURIER_PHONES.map(({ model, at, yaw }) => (
          <Prop
            key={model}
            model={model}
            dir="courier"
            width={2 * COURIER_PHONE_HALF}
            depth={2 * COURIER_PHONE_HALF}
            height={2.4}
            yaw={yaw}
            position={[at[0], 0.06, at[1]]}
          />
        ))}
      </Suspense>
      {contacts.map(({ at, label }) => (
        <group key={label} position={[at[0], 0.08, at[1]]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={run ? [DROP_REACH - 0.25, DROP_REACH, 32] : [2.7, 3, 24]}
            />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
          <mesh position={[0, 2.7, 0]} rotation={[0, Math.PI / 4, 0]}>
            <octahedronGeometry args={[0.65]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}
