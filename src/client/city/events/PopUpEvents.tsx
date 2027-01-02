// Temporary, shared-clock pop-up sites in Downtown Plaza. A small sign,
// host and portable staging mark the real participation location; they
// disappear with the occurrence and add no lights or per-frame allocations.
import { Html } from "@react-three/drei";
import { Suspense, useEffect, useState } from "react";
import {
  performanceCue,
  performanceKind,
  type PerformanceMove,
} from "../../../game/city/events/popupPerformance.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import { PopupRhythm } from "../../../audio/popupRhythm.ts";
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
  return event ? (
    <PopupSite key={`${event.kind}:${event.slot}`} event={event} />
  ) : null;
}

/** The host moves on the same clock as the response card, with localized backing. */
function PopupSite({ event }: { event: CityEvent }) {
  const [move, setMove] = useState<PerformanceMove>("groove");
  const kind = event.kind;
  useEffect(() => {
    if (!performanceKind(kind)) return undefined;
    const rhythm = new PopupRhythm();
    const poll = () => {
      const live = cityEventAt(kind, popupClocks[kind]());
      if (live?.slot !== event.slot) {
        rhythm.stop();
        return;
      }
      const time = wallSeconds();
      setMove(performanceCue(kind, event.slot, time).move);
      rhythm.update(
        kind,
        time,
        Math.hypot(
          event.where[0] - playerSpot.x,
          event.where[1] - playerSpot.z,
        ),
      );
    };
    poll();
    const timer = window.setInterval(poll, 125);
    return () => {
      window.clearInterval(timer);
      rhythm.stop();
    };
  }, [event, kind]);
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
      {/* A metallic busker backdrop or a low, jewel-toned party floor; both
          are portable and leave the walking surface unobstructed. */}
      {!merchant && (
        <group>
          <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={party ? [1.65, 1.85, 32] : [1.1, 1.22, 24]} />
            <meshBasicMaterial color={party ? "#f3a3e9" : "#f0c674"} />
          </mesh>
          <mesh position={[-1.7, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.12, 3.3]} />
            <meshBasicMaterial color={party ? "#78c9f2" : "#f0c674"} />
          </mesh>
          <mesh position={[1.7, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.12, 3.3]} />
            <meshBasicMaterial color={party ? "#78c9f2" : "#f0c674"} />
          </mesh>
        </group>
      )}
      <Suspense fallback={null}>
        <Doll
          position={[0, 0, -1]}
          look={HOST_LOOK}
          mood={merchant ? "idle" : "dance"}
          dance={move}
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
        {!merchant && <span> · Host</span>}
      </Html>
    </group>
  );
}
