// Temporary, shared-clock pop-up sites in Downtown Plaza. A small sign,
// host and portable staging mark the real participation location; they
// disappear with the occurrence and add no lights or per-frame allocations.
import { Html } from "@react-three/drei";
import { Suspense, useEffect, useState } from "react";
import {
  CITY_EVENTS,
  cityEventAt,
  type CityEvent,
} from "../../../game/city/events/cityEvents.ts";
import { POPUP_KINDS } from "../../../game/city/events/popups.ts";
import { DEFAULT_LOOK } from "../../../game/avatar/look.ts";
import { Doll } from "../../avatar/Doll.tsx";
import { playerSpot } from "../../world/playerSpot.ts";
import { popupClocks } from "./eventClocks.ts";

const HOST_LOOK = {
  ...DEFAULT_LOOK,
  outfitColor: "#7045cb",
  hairColor: "#2b1918",
};
const VIEW_DISTANCE = 65;

export function PopUpEvents() {
  const [event, setEvent] = useState<CityEvent | null>(null);
  useEffect(() => {
    const poll = () => {
      const live =
        POPUP_KINDS.map((kind) => cityEventAt(kind, popupClocks[kind]())).find(
          (entry) =>
            entry !== null &&
            Math.hypot(
              entry.where[0] - playerSpot.x,
              entry.where[1] - playerSpot.z,
            ) <= VIEW_DISTANCE,
        ) ?? null;
      setEvent((prior) =>
        prior?.kind === live?.kind && prior?.slot === live?.slot ? prior : live,
      );
    };
    poll();
    const timer = window.setInterval(poll, 500);
    return () => window.clearInterval(timer);
  }, []);
  if (!event) return null;
  const merchant = event.kind === "traveling-merchant";
  const party = event.kind === "popup-party";
  const color = merchant ? "#bc7c39" : party ? "#7c3fb8" : "#217c85";
  return (
    <group position={[event.where[0], 0, event.where[1]]}>
      {/* Flat portable mat, with the host behind it; no collision obstacles. */}
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4, 4]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.03, -1.7]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.6, 0.15]} />
        <meshBasicMaterial color="#ffe6b8" />
      </mesh>
      <Suspense fallback={null}>
        <Doll
          position={[0, 0, -1]}
          look={HOST_LOOK}
          mood={merchant ? "idle" : "dance"}
          seed={38}
          scriptedNpcMotion
        />
      </Suspense>
      <Html
        position={[0, 2.7, -1]}
        center
        distanceFactor={8}
        style={{
          whiteSpace: "nowrap",
          pointerEvents: "none",
          background: "#201a30",
          color: "#fff3d8",
          border: "1px solid #d6b171",
          borderRadius: "6px",
          padding: "4px 8px",
          fontSize: "12px",
        }}
      >
        {CITY_EVENTS[event.kind].title}
      </Html>
    </group>
  );
}
