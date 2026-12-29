// The dock's contextual actions as the action bar. Each action (the El to a
// station, Hail a taxi, Drive your car, Take a seat) registers itself with
// <DockAction>; <ActionDock> ranks them (game/dockActions.ts), shows the first
// three in a row (two on a phone), the first as the primary button, and folds
// the rest into a "More actions" disclosure with a count badge: a popover
// above the bar on a desktop, a bottom sheet on a phone. Every action keeps
// its own accessible name, so a screen reader and the keyboard reach all of
// them: the toggle is a button with aria-expanded, its list follows it in
// focus order, Escape closes it and hands focus back, and choosing an action
// closes it, as does a pointer press outside it. Labels past 22 characters are
// cut by the kit Button, which keeps the full text as the tooltip and the
// accessible name. Used by `Overlay.tsx`; the ranking rules are pure and live
// in `src/game/travel/dockActions.ts`, and the styles in `styles/dock.css`.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from "react";
import { dockSlots, layoutActions } from "../../../game/travel/dockActions.ts";
import { Button, Count, Sheet, usePhoneLayout } from "../kit/index.ts";

/** One registered action: `priority` ranks it (lower is first), `run` is a stable callback. */
type Spec = {
  id: string;
  priority: number;
  label: string;
  run: () => void;
};

/** What <DockAction> children use to join and leave the dock (by `id`). */
type Registry = {
  add: (spec: Spec) => void;
  remove: (id: string) => void;
};

// Null outside an <ActionDock>, where <DockAction> registers nothing.
const DockContext = createContext<Registry | null>(null);

/** Holds the registered actions; renders `children` (the actions, which draw
 * nothing themselves, and any plain buttons), then the shown actions and the
 * More menu. Put it inside the action bar (`.dock-actions`). */
export function ActionDock({
  children,
}: {
  children?: ReactNode;
}): JSX.Element {
  // Registered actions by id; a re-add with the same id replaces its entry.
  // Copies the Map on every change so React sees a new state value.
  const [specs, setSpecs] = useState<ReadonlyMap<string, Spec>>(new Map());
  const registry = useMemo<Registry>(
    () => ({
      add: (spec) => setSpecs((prev) => new Map(prev).set(spec.id, spec)),
      remove: (id) =>
        setSpecs((prev) => {
          const next = new Map(prev);
          next.delete(id);
          return next;
        }),
    }),
    [],
  );
  const phone = usePhoneLayout();
  const { shown, more } = layoutActions([...specs.values()], dockSlots(phone));
  const [open, setOpen] = useState(false);
  // Wraps the toggle and its list: the outside-press test and Escape's focus return use it.
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  // a menu with nothing left in it is shut
  const isOpen = open && more.length > 0;
  useEffect(() => {
    if (!isOpen) return;
    // Capture phase (see addEventListener below) so this Escape runs before
    // the dressing room's and the menu's and is consumed here.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // the dressing room and the menu also close on Escape: this one is first
      e.stopPropagation();
      setOpen(false);
      root.current
        ?.querySelector<HTMLButtonElement>(".dock-more-toggle")
        ?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (e.target instanceof Node && !root.current?.contains(e.target))
        setOpen(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [isOpen]);
  // The overflow buttons; the same nodes fill the desktop popover or the phone sheet.
  const list = more.map((a) => (
    <Button
      key={a.id}
      variant="secondary"
      onClick={() => {
        setOpen(false);
        a.run();
      }}
    >
      {a.label}
    </Button>
  ));
  return (
    <DockContext.Provider value={registry}>
      {children}
      {shown.map((a, i) => (
        <Button
          key={a.id}
          variant={i === 0 ? "primary" : "secondary"}
          onClick={a.run}
        >
          {a.label}
        </Button>
      ))}
      {more.length > 0 && (
        <div className="dock-more" ref={root}>
          <Button
            variant="secondary"
            className="dock-more-toggle"
            aria-label="More actions"
            aria-expanded={isOpen}
            aria-controls={listId}
            onClick={() => setOpen(!isOpen)}
          >
            <span aria-hidden="true">More</span>
            <Count value={more.length} aria-hidden="true" />
          </Button>
          {/* Phone: the sheet is mounted only while open. Desktop: the popover
              stays mounted and is toggled with `hidden`, so aria-controls always resolves. */}
          {phone ? (
            isOpen && (
              <Sheet
                title="More"
                className="dock-more-sheet"
                onClose={() => setOpen(false)}
                closeLabel="Close more actions"
              >
                <div
                  id={listId}
                  className="dock-more-list"
                  role="group"
                  aria-label="More actions"
                >
                  {list}
                </div>
              </Sheet>
            )
          ) : (
            <div
              id={listId}
              className="dock-more-list"
              role="group"
              aria-label="More actions"
              hidden={!isOpen}
            >
              {list}
            </div>
          )}
        </div>
      )}
    </DockContext.Provider>
  );
}

/** One contextual action, drawn by the surrounding <ActionDock>. Lower
 * `priority` ranks first; the label is the button's accessible name. */
export function DockAction({
  id,
  priority,
  label,
  onClick,
}: {
  id: string;
  priority: number;
  label: string;
  onClick: () => void;
}): null {
  const registry = useContext(DockContext);
  // the latest handler, behind a stable function, so a new closure each render
  // does not re-register the action
  const latest = useRef(onClick);
  latest.current = onClick;
  const run = useCallback(() => latest.current(), []);
  // Register on mount and whenever the ranking inputs change; unregister on cleanup.
  useEffect(() => {
    if (!registry) return;
    registry.add({ id, priority, label, run });
    return () => registry.remove(id);
  }, [registry, id, priority, label, run]);
  return null;
}
