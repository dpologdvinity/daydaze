// The always-mounted food HUD: the held tray with an eat or sip button, and the
// courier toast. It also runs the delivery clock every 250 ms, so orders land
// while the phone is closed.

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

const TOAST_MS = 4000;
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
  const [dismissed, setDismissed] = useState(false);
  const [hideStamina, setHideStamina] = useState(false);
  const [hideHeld, setHideHeld] = useState(false);

  // Couriers land while the phone is closed too, so the clock runs here.
  useEffect(() => {
    let previous = performance.now();
    const id = window.setInterval(() => {
      tickDeliveries(Date.now());
      const now = performance.now();
      // A sleeping/background tab adds no backlog of hunger or thirst.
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

  useEffect(() => {
    setHideHeld(false);
  }, [food.held]);

  const held = food.held;
  const heading = needLabel(food.needs, weedy);
  const staminaHud = staminaHudView(stamina, food.needs);
  useEffect(() => {
    if (!staminaHud.visible) setHideStamina(false);
  }, [staminaHud.visible]);
  // Once needs clear, let the next round of hunger or thirst announce itself.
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
