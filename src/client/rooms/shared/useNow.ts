// Hooks shared by the in-world game panels: `useNow` (performance.now()
// re-read each frame while running, and still when not), `usePressKeys` (the
// one-button keys) and `useEndOnUnmount` (end a game once its panel is truly
// gone). They are used by the order stations, routines and minigame panels.
import { useEffect, useRef, useState } from "react";
import { claimSpace } from "../../world/jump.ts";

/** performance.now(), re-read every animation frame while `running`, so a
 * panel's meters and clocks move. While running it is the frame's own
 * timestamp (the same clock as `performance.now()`); not running, it stays at
 * the last value. */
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

/** Keys that shouldn't drive a game while typing or picking in a control. */
export function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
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

/** Bookkeeping for one session key: how many mounted components share it, and
 * a counter that tells a pending end-microtask whether anything mounted or
 * unmounted since it was queued. */
interface EndEntry {
  active: number;
  token: number;
}

// Tracks active mounts and cleanup tokens per session identity (defaulting to
// `end` for module-level callbacks) so a stale unmount microtask cannot clear
// a replacement or still-mounted instance's shared session state.
const endEntries = new WeakMap<object, EndEntry>();

/**
 * Runs `end` (a game's leave) once the panel or scene is really gone. Dev
 * StrictMode unmounts and remounts every new component (and a Suspense
 * reappear re-runs effects); a click that lands in between started a game
 * a plain unmount cleanup would end at once. The remount comes in the same
 * flush, so `end` waits a microtask and skips if the component (or a fresh
 * instance sharing `key`) is mounted before it runs. Pass a stable `key`
 * (such as the shared session store) when `end` is created per instance.
 */
export function useEndOnUnmount(end: () => void, key?: object) {
  const endRef = useRef(end);
  const mountedRef = useRef(false);
  useEffect(() => {
    endRef.current = end;
  }, [end]);
  useEffect(() => {
    mountedRef.current = true;
    const sessionKey = key ?? endRef.current;
    const existing = endEntries.get(sessionKey);
    const entry = existing ?? { active: 0, token: 0 };
    if (!existing) endEntries.set(sessionKey, entry);
    entry.active += 1;
    entry.token += 1;
    return () => {
      mountedRef.current = false;
      entry.active -= 1;
      const mine = ++entry.token;
      queueMicrotask(() => {
        if (!mountedRef.current && entry.active === 0 && entry.token === mine) {
          endEntries.delete(sessionKey);
          endRef.current();
        }
      });
    };
  }, [key]);
}
