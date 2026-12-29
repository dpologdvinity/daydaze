// Courier job props in the city: the roadside phone booths where contracts
// are picked up, and the ring-and-diamond beacons that mark either every
// pickup contact (no run) or the active run's drop-off. Beacons use unlit
// materials, so they stay visible at night without adding scene lights.
// Contract data lives in game/city/events/courier.ts; `courierDesk` supplies
// the active run.
import { useFrame, useThree } from "@react-three/fiber";
import { useRef, useState } from "react";
import { AssetSlot } from "../../rooms/shared/AssetBoundary.tsx";
import { useQuality } from "../../world/quality.ts";
import { Prop } from "../../rooms/shared/Prop.tsx";
import {
  COURIER_PHONES,
  COURIER_PHONE_HALF,
} from "../../../game/city/layout.ts";
import {
  COURIER_DROPS,
  COURIER_PICKUPS,
  DROP_REACH,
  courierPhoneDetail,
} from "../../../game/city/events/courier.ts";
import { courierDesk } from "./courierDesk.ts";

/**
 * One phone booth. The model variant follows camera distance and quality
 * (`courierPhoneDetail`): `near` loads `<model>`, `far` the lighter
 * `<model>-lo`, `ultra` `<model>-ultra`, and null draws nothing. While a
 * variant loads or fails, `<model>-lo` and finally a box of the collision
 * footprint stand in. State changes only when the variant changes.
 */
function CourierPhone({ phone }: { phone: (typeof COURIER_PHONES)[number] }) {
  const { model, at, yaw } = phone;
  const tier = useQuality();
  const camera = useThree((s) => s.camera);
  const [detail, setDetail] = useState(() =>
    courierPhoneDetail(
      Math.hypot(
        camera.position.x - at[0],
        camera.position.y - 1.2,
        camera.position.z - at[1],
      ),
      tier,
    ),
  );
  const current = useRef(detail);
  // camera distance is measured to the booth's middle (1.2 m up)
  useFrame(() => {
    const distance = Math.hypot(
      camera.position.x - at[0],
      camera.position.y - 1.2,
      camera.position.z - at[1],
    );
    const next = courierPhoneDetail(distance, tier);
    if (next !== current.current) {
      current.current = next;
      setDetail(next);
    }
  });
  if (!detail) return null;
  const suffix = detail === "far" ? "-lo" : detail === "ultra" ? "-ultra" : "";
  // Even when every GLB fails, show the solid collision footprint.
  const fallback = (
    <mesh name={`courier-fallback-${model}`} position={[at[0], 1.26, at[1]]}>
      <boxGeometry
        args={[2 * COURIER_PHONE_HALF, 2.4, 2 * COURIER_PHONE_HALF]}
      />
      <meshStandardMaterial
        color={model === "classic-phone" ? "#aa2323" : "#506878"}
        roughness={0.8}
      />
    </mesh>
  );
  const prop = (name: string) => (
    <Prop
      model={name}
      dir="courier"
      width={2 * COURIER_PHONE_HALF}
      depth={2 * COURIER_PHONE_HALF}
      height={2.4}
      yaw={yaw}
      position={[at[0], 0.06, at[1]]}
    />
  );
  return (
    <AssetSlot
      key={detail}
      fallback={
        detail === "far" ? (
          fallback
        ) : (
          <AssetSlot fallback={fallback}>{prop(model + "-lo")}</AssetSlot>
        )
      }
    >
      {prop(model + suffix)}
    </AssetSlot>
  );
}

/** Phone booths plus the pickup or drop-off beacons for the current run state. */
export function CourierMarkers() {
  const { run } = courierDesk.use();
  const contacts = run ? [COURIER_DROPS[run.drop]] : COURIER_PICKUPS;
  const color = run ? "#64ffe0" : "#e6b45f";
  return (
    <>
      {COURIER_PHONES.map((phone) => (
        <CourierPhone key={phone.model} phone={phone} />
      ))}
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
