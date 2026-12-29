// The always-mounted food HUD: the held tray with an eat or sip button, and the
// courier toast, plus the hunger, thirst and stamina meters. It also runs the
// delivery and needs clock every 250 ms, so orders land while the phone is
// closed. State is in `../../food/store.ts`; styles are in `phone.css`.
// Mounted by `hud/Overlay.tsx`.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import "./phone.css";
import { isNewToast, playPhoneCue } from "../../../audio/phoneSounds.ts";
import { needLabel } from "../../../game/food/needs.ts";
import { staminaHudView } from "../../../game/dance/stamina.ts";
import { getStaminaSnapshot, onStaminaChange } from "../../world/stamina.ts";
import { CloseIcon } from "../icons.tsx";
import {
  clearToast,
  eatHeld,
  getFoodState,
  onFoodChange,
  tickDeliveries,
  tickNeeds,
  weedFelt,
} from "../../food/store.ts";

/** How long a courier toast stays up, in ms. */
const TOAST_MS = 4000;
/** Period of the delivery and needs clock, in ms. */
const TICK_MS = 250;

/**
 * The held tray and the courier's news. The live region stays mounted, so a
 * delivery is read out even when the tray is empty.
 */
export function FoodHud() {
  const food = useSyncExternalStore(onFoodChange, getFoodState);
  const stamina = useSyncExternalStore(onStaminaChange, getStaminaSnapshot);
  // the high meter publishes nothing as it fades, so the timer samples it
  const [weedy, setWeedy] = useState(weedFelt);
  // The player closed the needs panel (cleared again once needs clear).
  const [dismissed, setDismissed] = useState(false);
  // The player collapsed the stamina panel, or the held-food panel to a chip.
  const [hideStamina, setHideStamina] = useState(false);
  const [hideHeld, setHideHeld] = useState(false);

  // Couriers land while the phone is closed too, so the clock runs here.
  useEffect(() => {
    // performance.now() of the last tick, to turn wall time into elapsed seconds for the needs.
    let previous = performance.now();
    const id = window.setInterval(() => {
      tickDeliveries(Date.now());
      const now = performance.now();
      // A sleeping/background tab adds no backlog of hunger or thirst; a
      // single step is also capped at one second.
      const seconds = document.hidden
        ? 0
        : Math.min(1, (now - previous) / 1000);
      previous = now;
      tickNeeds(seconds);
      setWeedy(weedFelt());
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  // Track the highest seen toast id from initial mount so remounting never
  // replays an already-displayed notification.
  const lastToastId = useRef(food.toastId);
  useEffect(() => {
    if (isNewToast(food.toast, food.toastId, lastToastId.current)) {
      playPhoneCue("notification");
    }
    if (food.toastId > lastToastId.current) {
      lastToastId.current = food.toastId;
    }
    if (food.toast === null) return;
    const id = window.setTimeout(clearToast, TOAST_MS);
    return () => window.clearTimeout(id);
  }, [food.toast, food.toastId]);

  // A newly held item always reopens the held panel.
  useEffect(() => {
    setHideHeld(false);
  }, [food.held]);

  const held = food.held;
  // The needs panel title ("Hungry", ...) or null while no need is pressing.
  const heading = needLabel(food.needs, weedy);
  // Whether the stamina panel shows and its label, from dance stamina and needs.
  const staminaHud = staminaHudView(stamina, food.needs);
  useEffect(() => {
    if (!staminaHud.visible) setHideStamina(false);
  }, [staminaHud.visible]);
  // Once needs clear, let the next round of hunger or thirst announce itself.
  // (Setting state while rendering is React's allowed pattern for derived resets.)
  if (heading === null && dismissed) setDismissed(false);
  return (
    <div className="food-tray">
      <p className="food-toast" role="status" aria-live="polite">
        {food.toast ? (
          <>
            <span>{food.toast}</span>
            <button
              type="button"
              className="food-needs-close"
              aria-label="Close toast"
              onClick={clearToast}
            >
              <CloseIcon />
            </button>
          </>
        ) : (
          ""
        )}
      </p>
      {staminaHud.visible && !hideStamina && (
        <section className="food-needs" aria-label="Stamina and energy">
          <div className="food-needs-head">
            <span>{staminaHud.label}</span>
            <button
              type="button"
              className="food-needs-close"
              aria-label="Hide stamina and energy"
              onClick={() => setHideStamina(true)}
            >
              <CloseIcon />
            </button>
          </div>
          <label>
            {staminaHud.label}{" "}
            <meter
              aria-label="Stamina"
              min={0}
              max={1}
              low={0.25}
              high={0.6}
              optimum={1}
              value={stamina.level}
            />
          </label>
          <label>
            Energy{" "}
            <meter
              aria-label="Energy"
              min={0}
              max={1}
              low={0.3}
              high={0.7}
              optimum={1}
              value={stamina.energy}
            />
          </label>
        </section>
      )}
      {heading && !dismissed && (
        <section className="food-needs" aria-label="Food and water needs">
          <div className="food-needs-head">
            <strong>{heading}</strong>
            <button
              type="button"
              className="food-needs-close"
              aria-label="Close food and water needs"
              onClick={() => setDismissed(true)}
            >
              <CloseIcon />
            </button>
          </div>
          <label>
            Hunger{" "}
            <meter
              aria-label="Hunger"
              min={0}
              max={1}
              low={0.6}
              high={0.85}
              optimum={0}
              value={food.needs.hunger}
            />
          </label>
          <label>
            Thirst{" "}
            <meter
              aria-label="Thirst"
              min={0}
              max={1}
              low={0.6}
              high={0.85}
              optimum={0}
              value={food.needs.thirst}
            />
          </label>
          <p>Grab a snack and a soft drink, or order Plate Rush from Menu.</p>
        </section>
      )}
      {held && hideHeld && (
        <button
          type="button"
          className="hud-restore-chip food-held-chip"
          aria-label={`Show held ${held.name}`}
          onClick={() => setHideHeld(false)}
        >
          {held.name}
        </button>
      )}
      {held && !hideHeld && (
        <section className="food-held" aria-label="Held food">
          <div className="food-needs-head">
            <p>
              Holding <strong>{held.name}</strong>
            </p>
            <button
              type="button"
              className="food-needs-close"
              aria-label="Hide held food"
              onClick={() => setHideHeld(true)}
            >
              <CloseIcon />
            </button>
          </div>
          <button type="button" onClick={eatHeld}>
            {held.kind === "food" ? "Eat it" : "Sip it"}
          </button>
        </section>
      )}
    </div>
  );
}
