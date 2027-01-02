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

/** Browse, accept, decline and navigate to the next short activity. */
export function ContractsApp({
  state,
  venue,
  accountBound,
  onAccept,
  onDecline,
  onGo,
  onClose,
}: {
  state: ContractSession;
  venue: RoomId;
  accountBound: boolean;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  onGo: (spawn: Spawn) => void;
  onClose: () => void;
}) {
  return (
    <Dialog title="Contracts" className="phone-app" onClose={onClose}>
      <p>Choose a short challenge for your night out.</p>
      {state.lastCompleted && (
        <p role="status">
          Completed: {PRIZE_TABLES[state.lastCompleted].label}. Fresh offers are
          ready.
        </p>
      )}
      <ul className="phone-menu">
        {state.board.contracts.map((contract) => {
          const room = CONTRACT_DESTINATIONS[contract.game];
          if (!room) return null;
          const place = VENUE_PLACES.find((p) => p.room === room);
          const active = state.accepted === contract.id;
          return (
            <li key={contract.id}>
              <div>
                <strong>{contract.text}</strong>
                <p>
                  {contract.ladder} · {ROOMS[room].name}
                </p>
                <p>
                  {active
                    ? venue === room
                      ? "You're here. Finish the activity."
                      : "Accepted · travel to the venue."
                    : "Available"}
                </p>
                <small>
                  {accountBound
                    ? "Normal activity rewards"
                    : "+" + contract.xp.amount + " contract XP on completion"}
                </small>
              </div>
              {active ? (
                place &&
                venue !== room && (
                  <Button
                    onClick={() => {
                      onGo(place.spawn);
                      onClose();
                    }}
                  >
                    Go there
                  </Button>
                )
              ) : (
                <Button onClick={() => onAccept(contract.id)}>Accept</Button>
              )}
              <Button onClick={() => onDecline(contract.id)}>Decline</Button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
