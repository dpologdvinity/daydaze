// The panel shared by the order stations (espresso bar, boba bar): read the
// ticket, build the order from the station's ingredients, hand it over. The
// state is an `OrderSession` (`orderSession.ts`); the tickets, scoring and
// shift rules are in `src/game/economy/orders.ts`. Pay shows from the shared
// shift desk (`ui/state/shiftDesk.ts`) once a shift ends.
import { useServiceStatus } from "../../city/weather/daylight.ts";
import { Panel } from "../../ui/kit/index.ts";
import type { JSX } from "react";
import {
  score,
  shiftOver,
  ticket,
  TICKETS,
} from "../../../game/economy/orders.ts";
import { shiftDesk } from "../../ui/state/shiftDesk.ts";
import type { OrderSession } from "./orderSession.ts";

/** An order station's panel: read the ticket, build it from the station's
 * ingredients, hand it over. `title` names the panel's region. While the shop
 * is closed (`useServiceStatus`) the start button is disabled and shows why.
 * `intro` and `startLabel` are the pre-shift text; `vessel`, `serveLabel`,
 * `wrong`, `tipWord` and `tipsWord` retheme the wording per station. */
export function OrderPanel({
  session,
  title,
  intro,
  startLabel,
  vessel = "cup",
  serveLabel = "Hand it over",
  wrong = (name) => `That wasn't a ${name}`,
  tipWord = "tip",
  tipsWord = "tips",
}: {
  session: OrderSession;
  title: string;
  intro: string;
  startLabel: string;
  /** What each order is built in. */
  vessel?: string;
  /** The button that hands the order over. */
  serveLabel?: string;
  /** What a wrong order says, given the ticket's name. */
  wrong?: (name: string) => string;
  /** What the speed bonus is called, for one order and for the shift. */
  tipWord?: string;
  tipsWord?: string;
}): JSX.Element {
  const { station } = session;
  const closed = useServiceStatus(session.service);
  const s = session.store.use();
  const { slip } = shiftDesk.use();
  const label = (id: string) =>
    station.ingredients.find((i) => i.id === id)?.label ?? id;
  if (!s.on)
    return (
      <Panel title={title} className="game-panel" aria-label={title}>
        <p className="game-call">{closed ?? intro}</p>
        <button
          type="button"
          className="game-main"
          disabled={!!closed}
          onClick={() => session.start(performance.now())}
        >
          {startLabel}
        </button>
      </Panel>
    );
  const over = shiftOver(s.shift);
  const order = over ? null : ticket(station, s.shift.seed, s.shift.served);
  return (
    <Panel title={title} className="game-panel" aria-label={title}>
      <p className="game-score" aria-label="Shift">
        <span>{score(s.shift)} points</span>
        <span>
          {Math.min(s.shift.served + (over ? 0 : 1), TICKETS)}/{TICKETS}
        </span>
      </p>
      <p className="game-call" role="status">
        {over
          ? `Shift done: ${s.shift.right} of ${TICKETS} right, ${s.shift.tips} in ${tipsWord}`
          : s.last
            ? `${s.last.right ? `${s.last.name}, perfect${s.last.tip ? `: +${s.last.tip} ${tipWord}` : ""}` : wrong(s.last.name)}. Next: ${order?.name}`
            : `Ticket: ${order?.name}`}
      </p>
      {over && slip && slip.job === session.job && (
        <p className="game-call" role="status">
          Paid {slip.coins} coins and {slip.xp} Hustle XP
          {slip.clean ? " (clean shift bonus)" : ""}
          {slip.night ? " (night shift bonus)" : ""}
          {slip.slow ? ". Slow hours: half pay until tomorrow" : ""}
        </p>
      )}
      {over && slip && slip.job === session.job && slip.promotion && (
        <p className="game-call" role="status">
          Promoted to {slip.promotion}! +{slip.bonus} coins, and every shift
          pays more now
        </p>
      )}
      {!over && (
        <>
          <p className="game-call">
            In the {vessel}:{" "}
            {s.shift.cup.length ? s.shift.cup.map(label).join(", ") : "empty"}
          </p>
          <div className="game-row order-station">
            {station.ingredients.map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => session.add(i.id)}
              >
                {i.label}
              </button>
            ))}
          </div>
          <div className="game-row">
            <button
              type="button"
              className="game-main"
              onClick={() => session.handOver(performance.now())}
            >
              {serveLabel}
            </button>
            <button type="button" onClick={session.empty}>
              Dump the {vessel}
            </button>
          </div>
          <details>
            <summary>Recipe card</summary>
            <ul>
              {station.menu.map((d) => (
                <li key={d.name}>
                  {d.name}: {d.recipe.map(label).join(", ")}
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      {over && closed && <p role="status">{closed}</p>}
      <button
        type="button"
        onClick={
          over && !closed
            ? () => session.start(performance.now())
            : session.leave
        }
      >
        {over && !closed ? "Work another shift" : "Clock out"}
      </button>
    </Panel>
  );
}
