// The phone's short contract board. All destinations are existing city map
// entries; the guide shows real venue arrival and grade goal, and a completed
// accepted offer is replaced by the activity's normal prize settlement.
import { Button } from "../kit/index.ts";
import { Dialog } from "../../../minigames/Dialog.tsx";
import "./phone.css";
import { ROOMS, type RoomId, type Spawn } from "../../../game/rooms.ts";
import { PRIZE_TABLES } from "../../../game/economy/prizes.ts";
import { VENUE_PLACES } from "../../../game/city/places.ts";
import {
  CONTRACT_DESTINATIONS,
  type ContractSession,
} from "../../../game/economy/contractSession.ts";
import type { Contract } from "../../../game/economy/contracts.ts";

type ContractControls = {
  venue: RoomId;
  busy: boolean;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  onGo: (spawn: Spawn) => void;
  onClose: () => void;
};

/** A single offer, with its validated destination and actual arrival state. */
function ContractOffer({
  contract,
  active,
  venue,
  busy,
  onAccept,
  onDecline,
  onGo,
  onClose,
}: ContractControls & { contract: Contract; active: boolean }) {
  const room = CONTRACT_DESTINATIONS[contract.game];
  if (!room) return null;
  const place = VENUE_PLACES.find((p) => p.room === room);
  const arrived = room === venue;
  const status = active
    ? arrived
      ? "You're here. Finish the activity."
      : "Accepted · travel to the venue."
    : "Available";
  const travel = () => {
    if (!place) return;
    onGo(place.spawn);
    onClose();
  };
  return (
    <li data-active={active}>
      <div className="contract-info">
        <strong>{contract.text}</strong>
        <p>
          {contract.ladder} · {ROOMS[room].name}
        </p>
        <p className="contract-status">{status}</p>
        <small>+{contract.xp.amount} contract XP on completion</small>
      </div>
      <div className="contract-actions">
        {!active && (
          <Button disabled={busy} onClick={() => onAccept(contract.id)}>
            Accept
          </Button>
        )}
        {active && place && !arrived && (
          <Button disabled={busy} onClick={travel}>
            Go there
          </Button>
        )}
        <Button disabled={busy} onClick={() => onDecline(contract.id)}>
          Decline
        </Button>
      </div>
    </li>
  );
}

/** Browse, accept, decline and navigate to the next short activity. */
export function ContractsApp({
  state,
  notice,
  onRetry,
  ...controls
}: ContractControls & {
  state: ContractSession | undefined;
  notice: string;
  onRetry: () => void;
}) {
  const { busy, onClose } = controls;
  return (
    <Dialog
      title="Contracts"
      className="phone-app contracts-app"
      onClose={onClose}
    >
      <p>Choose a short challenge for your night out.</p>
      {notice && <p role="alert">{notice}</p>}
      {busy && <p role="status">Updating contracts…</p>}
      {!state && !busy && <Button onClick={onRetry}>Retry</Button>}
      {state?.lastCompleted && (
        <p role="status">
          Completed: {PRIZE_TABLES[state.lastCompleted].label}. Fresh offers are
          ready.
        </p>
      )}
      <ul className="phone-menu" aria-label="Available contracts">
        {state?.board.contracts.map((contract) => (
          <ContractOffer
            key={contract.id}
            contract={contract}
            active={state.accepted === contract.id}
            {...controls}
          />
        ))}
      </ul>
    </Dialog>
  );
}
