// The nail station's client session: the shift in progress, when this client
// sat, and the last result, over the pure nail rules in
// `src/game/avatar/nails.ts`. Module-level state read by ./NailPanel.tsx;
// part of the salon (see ../README.md).
import { serviceIsOpen } from "../../../city/weather/daylight.ts";
import {
  finish,
  newSession,
  paint,
  sessionOver,
  type Nail,
  type Session,
} from "../../../../game/avatar/nails.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/**
 * A shift at the nail station: `session` (the pure game state), `since` (the
 * performance.now() stamp when the current client sat, for the speed tip) and
 * `last` (how many of the five nails matched and the tip, for the last client).
 */
interface State {
  on: boolean;
  session: Session;
  since: number;
  last: { right: number; tip: number } | null;
}

/** The idle state: no shift running. */
const OFF: State = {
  on: false,
  session: newSession(0),
  since: 0,
  last: null,
};

/** The shared nail-station store. */
export const nails = createStore(OFF);

/** Starts a shift with a random seed (so the clients' wanted sets differ per shift); does nothing while the salon is closed. */
export function start(now: number) {
  if (!serviceIsOpen("salon")) return;
  nails.set({
    on: true,
    session: newSession(Math.floor(Math.random() * 1e6)),
    since: now,
    last: null,
  });
}

/** Abandons the shift. Nothing is awarded: points are paid only when the last client is handed over. */
export const leave = () => nails.set(OFF);

/** Paints one nail (index 0-4) with the chosen polish and finish; the panel only offers it while a shift is on. */
export function coat(nail: number, c: Nail) {
  nails.set({ session: paint(nails.get().session, nail, c) });
}

/**
 * Hands the client back at `now` (performance.now()): scores the set and
 * moves to the next client. Ignored when no shift is on or it is over. The
 * final hand-over pays the shift's points once (`award`).
 */
export function handOver(now: number) {
  const s = nails.get();
  if (!s.on || sessionOver(s.session)) return;
  const r = finish(s.session, (now - s.since) / 1000);
  nails.set({
    session: r.session,
    since: now,
    last: { right: r.right, tip: r.tip },
  });
  if (sessionOver(r.session)) award("nails", r.session.points);
}
