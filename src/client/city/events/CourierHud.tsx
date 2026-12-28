// Courier jobs are saved with the wallet. This HUD samples the current city
// car, advances the contract clock, and offers a contact only within reach.
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  COURIER_DEPOSIT,
  COURIER_DROPS,
  COURIER_DURATION,
  COURIER_PICKUPS,
  COURIER_REWARD,
  acceptCourier,
  attachCourierClaim,
  damageCourier,
  failCourier,
  finishCourier,
  nearCourierPickup,
  pickCourierDrop,
} from "../../../game/city/events/courier.ts";
import { playCourierCue } from "../../../audio/courierSounds.ts";
import { neighborhoodAt } from "../../../game/city/cells.ts";
import { seededRng } from "../../../game/dialogue/pick.ts";
import { vec2 } from "../../../game/core/typed.ts";
import { COURIER_OUTFIT } from "../../../game/avatar/wardrobe.ts";
import type { SaveV1 } from "../../../game/save.ts";
import { driving } from "../../world/driving.ts";
import { isSceneReady } from "../../world/ready.ts";
import { courierHeat, lowerCourierHeat, crashHeat } from "../../world/heat.ts";
import { CloseIcon } from "../../ui/icons.tsx";
import { account } from "../../net/account.ts";
import {
  reportCourierFinish,
  startCourierContract,
  type Adopt,
} from "../../net/progress.ts";
import { courierDesk, courierImpact } from "./courierDesk.ts";

const MESSAGES = {
  delivered: "Delivery complete. Deposit returned.",
  expired: "Delivery expired. Deposit lost.",
  seized: "Cargo seized by police. Deposit lost.",
  abandoned: "Contract abandoned. Deposit lost.",
};

function currentCar() {
  return driving.session?.kind === "city" && isSceneReady()
    ? driving.session.car
    : null;
}

export function CourierHud({
  save,
  setSave,
  inCity,
  fading,
  adoptProgress,
}: {
  save: SaveV1;
  setSave: Dispatch<SetStateAction<SaveV1>>;
  inCity: boolean;
  fading: boolean;
  adoptProgress: Adopt;
}) {
  const { run, result, reputation } = save.courier;
  const previousRun = useRef(run);
  const previousAccount = useRef<string | null>(account.get().me?.id ?? null);
  const acceptedRef = useRef(false);
  const warnedRun = useRef<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const [hidden, setHidden] = useState(false);
  const lastDistrict = useRef<ReturnType<typeof neighborhoodAt> | null>(null);

  useEffect(() => {
    courierDesk.set({ run: inCity ? run : null });
    if (run) acceptedRef.current = false;
    const prev = previousRun.current;
    const accountId = account.get().me?.id ?? null;
    // Settle server-issued contracts even if the run ended outside the city
    // (leaving the city abandons cargo; arrest seizes it), unless the active
    // account switched underneath the previous run.
    if (prev && !run && result && previousAccount.current === accountId) {
      reportCourierFinish(
        prev.endsAt,
        prev.claimId,
        result,
        prev.health,
        adoptProgress,
      );
    }
    previousAccount.current = accountId;
    // A save can be restored in a different room or received from another tab.
    // Only actual city travel should abandon the cargo.
    if (!inCity) {
      previousRun.current = run;
      lastDistrict.current = null;
      return;
    }
    if (run) {
      courierHeat();
      if (!prev || prev.endsAt !== run.endsAt) {
        const car = currentCar();
        const pickup =
          car && nearCourierPickup(vec2(car.position[0], car.position[1]));
        void playCourierCue(
          pickup && pickup !== COURIER_PICKUPS[0] ? "accepted" : "handoff",
        );
      } else if (run.health < prev.health) void playCourierCue("damage");
    } else if (prev && result) {
      if (result === "delivered") {
        lowerCourierHeat();
        void playCourierCue("delivered");
      } else void playCourierCue(result === "seized" ? "seized" : "failed");
    }
    if (!run || !prev) lastDistrict.current = null;
    previousRun.current = run;
  }, [inCity, run, result, adoptProgress]);

  useEffect(() => {
    if (!inCity) return;
    courierImpact.report = (damage) => setSave((s) => damageCourier(s, damage));
    return () => {
      courierImpact.report = null;
    };
  }, [inCity, setSave]);

  useEffect(() => {
    if (!inCity) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (!run) return;
      if (time >= run.endsAt) {
        setSave((s) =>
          s.courier.run?.endsAt === run.endsAt ? failCourier(s, "expired") : s,
        );
        return;
      }
      if (fading) return;
      if (run.endsAt - time <= 15_000 && warnedRun.current !== run.endsAt) {
        warnedRun.current = run.endsAt;
        void playCourierCue("warning");
      }
      const car = currentCar();
      if (!car) return;
      const district = neighborhoodAt(car.position);
      if (lastDistrict.current && district !== lastDistrict.current)
        crashHeat(10);
      lastDistrict.current = district;
      const position = vec2(car.position[0], car.position[1]);
      const { speed } = car;
      setSave((s) =>
        s.courier.run?.endsAt === run.endsAt
          ? finishCourier(s, position, speed, time)
          : s,
      );
    };
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [fading, inCity, run, setSave]);

  if (!inCity && !result) return null;
  const car = inCity && !fading ? currentCar() : null;
  const pickup = car && nearCourierPickup(car.position);
  const drop = run && COURIER_DROPS[run.drop];
  if (!run && !result && !car) return null;
  const distance =
    car && drop
      ? Math.round(
          Math.hypot(
            car.position[0] - drop.at[0],
            car.position[1] - drop.at[1],
          ),
        )
      : null;
  const direction =
    car && drop
      ? ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][
          (Math.round(
            Math.atan2(
              drop.at[0] - car.position[0],
              car.position[1] - drop.at[1],
            ) /
              (Math.PI / 4),
          ) +
            8) %
            8
        ]
      : null;
  const remaining = run ? Math.max(0, Math.ceil((run.endsAt - now) / 1000)) : 0;
  const clock = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;

  const accept = () => {
    const current = currentCar();
    if (
      !current ||
      fading ||
      !inCity ||
      save.courier.run ||
      acceptedRef.current
    )
      return;
    const time = Date.now();
    const random = seededRng(time)();
    const position = vec2(current.position[0], current.position[1]);
    const contact = nearCourierPickup(position);
    const pickupIndex = contact ? COURIER_PICKUPS.indexOf(contact) : -1;
    const dropIndex = contact ? pickCourierDrop(contact.at, random) : null;
    if (save.coins < COURIER_DEPOSIT || pickupIndex < 0 || dropIndex === null)
      return;
    acceptedRef.current = true;
    setSave((s) => acceptCourier(s, position, time, random));
    void startCourierContract(
      pickupIndex,
      dropIndex,
      time + COURIER_DURATION,
      (endsAt, claimId) =>
        setSave((s) => attachCourierClaim(s, endsAt, claimId)),
      adoptProgress,
    );
  };
  if (hidden) {
    return (
      <button
        type="button"
        className="hud-restore-chip courier-hud-chip"
        aria-label="Show courier"
        onClick={() => setHidden(false)}
      >
        Courier
      </button>
    );
  }
  return (
    <section className="courier-hud" aria-label="Courier contract">
      <button
        type="button"
        className="popup-close courier-hud-close"
        aria-label="Hide courier"
        onClick={() => setHidden(true)}
      >
        <CloseIcon />
      </button>
      {run && drop ? (
        <>
          <strong>Courier · {drop.label}</strong>
          <span>
            Time {clock} · Cargo {run.health}%
          </span>
          <progress value={run.health} max={100} aria-label="Cargo integrity" />
          <span>
            {distance === null
              ? "Get back in your car"
              : `${distance} m ${direction ?? ""} · Pull into the mint marker`}
          </span>
          <span>
            {Math.floor((COURIER_REWARD * run.health) / 100)} coins + deposit
          </span>
          <button
            type="button"
            onClick={() => setSave((s) => failCourier(s, "abandoned"))}
          >
            Abandon cargo
          </button>
        </>
      ) : (
        <>
          {result && (
            <div role="status">
              {MESSAGES[result]}
              {result === "delivered" &&
                save.wardrobe.includes(COURIER_OUTFIT) &&
                " Night runner is in your closet."}
              <button
                type="button"
                onClick={() =>
                  setSave((s) => ({
                    ...s,
                    courier: { ...s.courier, result: null },
                  }))
                }
              >
                Dismiss
              </button>
            </div>
          )}
          {car && (
            <>
              <strong>{pickup ? pickup.label : "Courier contacts"}</strong>
              {pickup ? (
                <>
                  <span>
                    Sealed stolen goods · {COURIER_DEPOSIT} coin deposit
                  </span>
                  <span>{COURIER_REWARD} coins for an undamaged delivery</span>
                  <button
                    type="button"
                    disabled={save.coins < COURIER_DEPOSIT}
                    onClick={accept}
                  >
                    Accept courier run
                  </button>
                </>
              ) : (
                <span>Look for gold contacts on the city map.</span>
              )}
            </>
          )}
        </>
      )}
      <small>Courier street reputation {reputation}</small>
    </section>
  );
}
