// Lazy-loaded HUD overlay for venue backroom heists (#253): displays the
// keycard status, loot escape banner, pickpocket hold control, safe open
// shortcut, active SafeModal, and the bouncer grapple ejection overlay.
import { useEffect, useState, type JSX } from "react";
import { loadDialogue, pickLine } from "../../../game/dialogue/pick.ts";
import { isHeistRoom } from "../../../game/heist/venues.ts";
import type { RoomId } from "../../../game/rooms.ts";
import { useVenue } from "../../city/here.ts";
import { Panel } from "../../ui/kit/index.ts";
import {
  finishHeistGrapple,
  heistDesk,
  openSafeModal,
  setPickpocketHeld,
} from "./heistDesk.ts";
import { SafeModal } from "./SafeModal.tsx";

const GRAPPLE_MS = 2200;

const REASON_COPY = {
  vision: "A bouncer spotted you in the restricted corner.",
  camera: "The security camera locked onto you.",
  laser: "You tripped the infrared beam.",
  alarm: "The safe's silent alarm tripped.",
} as const;

/** Brief bouncer grapple alert before ejecting the player out the door. */
function GrappleOverlay({
  room,
  reason,
  seizedCoins,
}: {
  room: RoomId;
  reason: keyof typeof REASON_COPY;
  seizedCoins: number;
}): JSX.Element {
  const [line, setLine] = useState("Hold it — you're not cleared back here.");
  useEffect(() => {
    let active = true;
    loadDialogue().then(
      () => {
        if (!active) return;
        const picked = pickLine({
          role: "bouncer",
          situation: "action-leaving-without-paying",
          context: { venue: room },
          rng: Math.random,
        });
        setLine(picked.text);
      },
      () => {},
    );
    const timer = window.setTimeout(finishHeistGrapple, GRAPPLE_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [room]);

  return (
    <Panel
      title="Bouncer Grapple"
      className="home-panel arrest"
      role="alert"
      aria-label="Bouncer Grapple"
    >
      <p>{REASON_COPY[reason]}</p>
      <p className="arrest-line">{line}</p>
      {seizedCoins > 0 && <p>Loot seized: {seizedCoins} coins.</p>}
      <button type="button" onClick={finishHeistGrapple}>
        Leave now
      </button>
    </Panel>
  );
}

/**
 * Contextual HUD for heist venues. Renders nothing outside heist rooms unless
 * a grapple or safe modal is active.
 */
export function HeistHud({ room }: { room: RoomId }): JSX.Element | null {
  const activeRoom = useVenue(room);
  const { keycards, pendingLoot, openSafe, nearSafe, pickpocket, grapple } =
    heistDesk.use();

  if (grapple) {
    return (
      <GrappleOverlay
        room={grapple.room}
        reason={grapple.reason}
        seizedCoins={grapple.seizedCoins}
      />
    );
  }

  if (openSafe) {
    return <SafeModal room={openSafe} />;
  }

  if (!isHeistRoom(activeRoom)) return null;

  const hasKeycard = Boolean(keycards[activeRoom]);
  const loot = pendingLoot?.room === activeRoom ? pendingLoot : null;
  const showSafeBtn = nearSafe === activeRoom;

  if (!hasKeycard && !loot && !pickpocket && !showSafeBtn) return null;

  return (
    <div
      className="heist-hud"
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        left: "50%",
        bottom: "76px",
        transform: "translateX(-50%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "6px",
        zIndex: 40,
        pointerEvents: "none",
      }}
    >
      {loot && (
        <div
          style={{
            background: "rgba(18, 22, 34, 0.92)",
            color: "#4dff88",
            padding: "6px 12px",
            borderRadius: "999px",
            fontSize: "0.85rem",
            fontWeight: 700,
          }}
        >
          Escape to the exit · +{loot.coins} coins
        </div>
      )}
      {hasKeycard && !loot && (
        <div
          style={{
            background: "rgba(18, 22, 34, 0.9)",
            color: "#3fe0d0",
            padding: "4px 10px",
            borderRadius: "999px",
            fontSize: "0.8rem",
            fontWeight: 600,
          }}
        >
          Keycard lifted
        </div>
      )}
      {pickpocket && (
        <button
          type="button"
          style={{ pointerEvents: "auto" }}
          onPointerDown={() => setPickpocketHeld(true)}
          onPointerUp={() => setPickpocketHeld(false)}
          onPointerLeave={() => setPickpocketHeld(false)}
          onPointerCancel={() => setPickpocketHeld(false)}
        >
          Hold E to lift keycard ({pickpocket.label}) ·{" "}
          {Math.round(pickpocket.progress * 100)}%
        </button>
      )}
      {showSafeBtn && !loot && (
        <button
          type="button"
          style={{ pointerEvents: "auto" }}
          onClick={() => openSafeModal(activeRoom)}
        >
          {hasKeycard ? "Crack Safe" : "Inspect Safe (Keycard needed)"}
        </button>
      )}
    </div>
  );
}
