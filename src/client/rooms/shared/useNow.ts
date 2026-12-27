// A hook for panels with live meters: performance.now() re-read each frame
// while running, and still when not.
import { useEffect, useState } from "react";
import { claimSpace } from "../../world/jump.ts";

/** performance.now(), re-read every animation frame while `running`, so a
 * panel's meters and clocks move. */
export function useNow(running: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!running) return;
    let id = requestAnimationFrame(function tick(t) {
      setNow(t);
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [running]);
  return now;
}

/** Keys that shouldn't drive a game while typing in chat. */
export function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
  );
}

/** Space or Enter press the game's one button (unless a button has focus,
 * which presses itself), Escape leaves. */
export function usePressKeys(
  active: boolean,
  press: (now: number) => void,
  leave: () => void,
) {
  useEffect(() => {
    if (!active) return;
    const releaseSpace = claimSpace();
    const key = (e: KeyboardEvent) => {
      if (typing(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === "Space" || e.code === "Enter") {
        if (e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        press(performance.now());
      } else if (e.code === "Escape") leave();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      releaseSpace();
    };
  }, [active, press, leave]);
}

interface EndEntry {
  active: number;
  token: number;
}

// Tracks active mounts and cleanup tokens per `end` callback so a stale
// unmount microtask cannot clear a replacement or still-mounted instance's
// shared session state.
const endEntries = new WeakMap<() => void, EndEntry>();

/**
 * Runs `end` (a game's leave) once the panel or scene is really gone. Dev
 * StrictMode unmounts and remounts every new component (and a Suspense
 * reappear re-runs effects); a click that lands in between started a game
 * a plain unmount cleanup would end at once. The remount comes in the same
 * flush, so `end` waits a microtask and skips if the component (or a fresh
 * instance sharing `end`) is mounted before it runs.
 */
export function useEndOnUnmount(end: () => void) {
  useEffect(() => {
    const existing = endEntries.get(end);
    const entry = existing ?? { active: 0, token: 0 };
    if (!existing) endEntries.set(end, entry);
    entry.active += 1;
    entry.token += 1;
    return () => {
      entry.active -= 1;
      const mine = ++entry.token;
      queueMicrotask(() => {
        if (entry.active === 0 && entry.token === mine) {
          endEntries.delete(end);
          end();
        }
      });
    };
  }, [end]);
}
