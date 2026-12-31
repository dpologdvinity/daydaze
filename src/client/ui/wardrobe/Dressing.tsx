// The dressing room drawer: slides in from the right (a bottom sheet on
// phones), Esc closes it, and focus returns to the toggle. The toggle button is
// portaled into the HUD's top-right cluster; the drawer's contents (the Mirror)
// are passed as `children` by `hud/Overlay.tsx`. Styles: `../styles/dressing.css`.
// The drawer is always mounted (`data-open` drives its slide), so the Mirror
// inside can keep its state between openings.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { CloseIcon, MirrorIcon } from "../icons.tsx";
import { driving } from "../../world/driving.ts";

/** True while the player is driving, riding or about to drive; includes
 * passengers and requests, which have no race HUD of their own. */
const isInVehicle = () =>
  driving.session !== null ||
  driving.request !== null ||
  driving.passenger !== null;

/**
 * The dressing room: a toggle and a drawer that slides in from the right
 * (a bottom sheet on phones). Esc closes it; focus moves in on open and back
 * to the toggle on close.
 */
export function Dressing({
  open,
  onOpenChange,
  frozen,
  onFrozenChange,
  toggleHost,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Whether the preview doll's pose is held still, and the button that flips it. */
  frozen: boolean;
  onFrozenChange: (frozen: boolean) => void;
  /** The top-right cluster the toggle button is drawn into; null until it mounts. */
  toggleHost: HTMLElement | null;
  children: ReactNode;
}) {
  // The toggle (focus returns here on close) and the drawer title (focus lands here on open).
  const toggle = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  // Vehicle state is not a React store, so poll it every 100 ms. The dressing
  // room cannot be opened in a vehicle, and closes if one starts.
  const [inVehicle, setInVehicle] = useState(isInVehicle);
  useEffect(() => {
    const id = window.setInterval(() => setInVehicle(isInVehicle()), 100);
    return () => window.clearInterval(id);
  }, []);

  // Focus moves after the drawer is visible, so it waits one frame for React.
  // Opening is refused while in a vehicle.
  const setOpen = useCallback(
    (next: boolean) => {
      // Check live state as well as the HUD: a ride can start between polls.
      if (next && isInVehicle()) return;
      onOpenChange(next);
      requestAnimationFrame(() =>
        (next ? title.current : toggle.current)?.focus(),
      );
    },
    [onOpenChange],
  );

  // A ride that starts with the drawer open closes it.
  useEffect(() => {
    if (inVehicle && open) setOpen(false);
  }, [inVehicle, open, setOpen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  return (
    <>
      {toggleHost &&
        createPortal(
          // the kit's icon button look (ui-button), with its label shown on desktop
          <button
            ref={toggle}
            type="button"
            className="ui-button hud-btn dressing-toggle"
            data-variant="icon"
            aria-label="Dressing room"
            aria-expanded={open}
            aria-controls="dressing"
            disabled={inVehicle && !open}
            title={
              inVehicle
                ? "Park or finish your ride to customize your character"
                : undefined
            }
            onClick={() => setOpen(!open)}
          >
            <MirrorIcon />
            <span className="hud-btn-label" aria-hidden="true">
              Dressing room
            </span>
          </button>,
          toggleHost,
        )}

      {open && (
        <p className="dressing-hint">
          Drag to rotate · Scroll or pinch to zoom · Arrow keys to pan
          <button
            type="button"
            className="ui-button"
            data-variant="ghost"
            aria-pressed={frozen}
            onClick={() => onFrozenChange(!frozen)}
          >
            {frozen ? "Resume movement" : "Freeze pose"}
          </button>
        </p>
      )}

      <section
        id="dressing"
        className="dressing"
        data-open={open}
        aria-labelledby="dressing-title"
      >
        <div className="dressing-glass">
          <header className="dressing-head">
            <h2 id="dressing-title" ref={title} tabIndex={-1}>
              Get the look
            </h2>
            <button
              type="button"
              className="dressing-close"
              aria-label="Close dressing room"
              onClick={() => setOpen(false)}
            >
              <CloseIcon />
            </button>
          </header>
          {children}
        </div>
      </section>
    </>
  );
}
