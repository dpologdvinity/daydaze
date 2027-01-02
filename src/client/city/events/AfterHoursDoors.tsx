// Two discreet physical alternate door markers, on existing nightlife facades.
// Emissive material is enough to signal the open window; no new real lights.
import {
  AFTER_HOURS,
  AFTER_HOURS_IDS,
  afterHoursStatus,
} from "../../../game/venues/nightlife/afterHours.ts";
import { useCityHour } from "../weather/daylight.ts";
import { useNeighborhood } from "../here.ts";
import type { PickHandler } from "../../rooms/shared/Floor.tsx";

export function AfterHoursDoors({ onPick }: { onPick: PickHandler }) {
  const hour = useCityHour();
  const district = useNeighborhood();
  if (district !== "nightlife-row") return null;
  return AFTER_HOURS_IDS.map((id) => {
    const route = AFTER_HOURS[id];
    const { open, theme } = afterHoursStatus(id, hour);
    const color = theme?.color ?? "#645544";
    return (
      <group
        key={id}
        name={"after-hours-" + id}
        position={[route.door[0], 0, route.door[1]]}
        rotation={[0, route.yaw, 0]}
        onClick={(event) => {
          if (event.delta > 6) return;
          event.stopPropagation();
          onPick(route.approach);
        }}
      >
        <mesh position={[0, 1.15, 0.07]}>
          <boxGeometry args={[1.12, 2.3, 0.12]} />
          <meshStandardMaterial color="#201d26" roughness={0.75} />
        </mesh>
        <mesh position={[0.34, 1.03, 0.17]}>
          <boxGeometry args={[0.12, 0.3, 0.09]} />
          <meshStandardMaterial
            color="#aa9060"
            metalness={0.65}
            roughness={0.35}
          />
        </mesh>
        <mesh position={[0, 2.44, 0.22]}>
          <cylinderGeometry args={[0.16, 0.16, 0.32, 6]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={open ? 1.2 : 0}
            roughness={0.5}
          />
        </mesh>
      </group>
    );
  });
}
