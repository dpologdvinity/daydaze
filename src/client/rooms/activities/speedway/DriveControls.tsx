// Touch and keyboard driving controls, part of `activities/speedway` (mounted
// by `SpeedwayPanels.tsx`): on-screen pedals and steering, plus the key map.
// They only set flags in the shared `driving` store (`../../../world/driving.ts`)
// that the scene reads each frame; shown only while a drive session runs.
import {
  useEffect,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent,
} from "react";
import { driving, setControl, type Control } from "../../../world/driving.ts";
import { ignoresKeys } from "../../../world/keyTargets.ts";
import { useHud } from "./RaceHud.tsx";

// Keys that press a focused on-screen pedal, as a native button would (the
// pedals hold the control down from keydown to keyup).
const PEDAL_KEYS = new Set([" ", "Enter"]);

// Keys by physical position (`KeyboardEvent.code`), so WASD works on any
// layout. Each maps to one of the four controls the car reads.
const KEYS: Partial<Record<string, Control>> = {
  KeyW: "throttle",
  ArrowUp: "throttle",
  KeyS: "brake",
  ArrowDown: "brake",
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
};

/**
 * Keys and on-screen pedals for the car, with side view and leave. Pressing
 * Escape or "Leave the car" files a `leave` request. Keys are ignored while
 * typing in a field or with a modifier held, and every control is released on
 * window blur so a car does not keep driving after alt-tab. Renders nothing
 * on foot; while driving it adds `driving` to `<body>` so the walk-mode bars
 * step aside.
 */
export function DriveControls(): JSX.Element | null {
  const hud = useHud();
  const [sideView, setSideView] = useState(driving.sideView);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!driving.session || e.altKey || e.ctrlKey || e.metaKey) return;
      if (ignoresKeys(e.target, e.code)) return;
      if (e.code === "Escape") {
        driving.request = "leave";
        return;
      }
      const control = KEYS[e.code];
      if (!control) return;
      e.preventDefault();
      setControl(control, true);
    };
    const up = (e: KeyboardEvent) => {
      const control = KEYS[e.code];
      if (control) setControl(control, false);
    };
    const blur = () => {
      setControl("throttle", false);
      setControl("brake", false);
      setControl("left", false);
      setControl("right", false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const inCar = hud !== null;
  // the walk-mode mood and view bars give way to the pedals while driving
  useEffect(() => {
    if (!inCar) return;
    document.body.classList.add("driving");
    return () => document.body.classList.remove("driving");
  }, [inCar]);

  if (!hud) return null;

  // props for one on-screen pedal button: pointer capture holds it while a
  // finger is down, and a lost capture or cancel releases it
  const pedal = (control: Control, label: string, className: string) => ({
    "aria-label": label,
    className,
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      setControl(control, true);
    },
    onPointerUp: () => setControl(control, false),
    onPointerCancel: () => setControl(control, false),
    onLostPointerCapture: () => setControl(control, false),
    onKeyDown: (e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (!PEDAL_KEYS.has(e.key)) return;
      e.preventDefault();
      setControl(control, true);
    },
    onKeyUp: (e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (PEDAL_KEYS.has(e.key)) setControl(control, false);
    },
  });

  return (
    <section className="drive-controls" aria-label="Driving">
      <div className="drive-top">
        <button
          type="button"
          aria-pressed={sideView}
          onClick={() => {
            driving.sideView = !driving.sideView;
            setSideView(driving.sideView);
          }}
        >
          Side view
        </button>
        <button
          type="button"
          onClick={() => {
            driving.request = "leave";
          }}
        >
          Leave the car
        </button>
      </div>
      <div className="drive-steer">
        <button type="button" {...pedal("left", "Steer left", "steer")}>
          ◀
        </button>
        <button type="button" {...pedal("right", "Steer right", "steer")}>
          ▶
        </button>
      </div>
      <div className="drive-pedals">
        <button
          type="button"
          {...pedal("brake", "Brake or reverse", "pedal brake")}
        >
          Brake
        </button>
        <button type="button" {...pedal("throttle", "Gas", "pedal gas")}>
          Gas
        </button>
      </div>
    </section>
  );
}
