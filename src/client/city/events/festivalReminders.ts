// Browser-local festival preferences and one-time receipt journal. The same
// state is shared between the phone, calendar and global reminder HUD.
import { useSyncExternalStore } from "react";
import {
  parseReminders,
  toggleReminder,
  updateReminders,
  type FestivalReminders,
} from "../../../game/events/festivals/discovery.ts";
import type { FestivalScheduleRow } from "../../../game/events/festivals/schedule.ts";

const REMINDER_STORAGE = "daydaze-festival-reminders-v1";
let state: FestivalReminders = {};
let initialized = false;
let storageUnavailable = false;
const listeners = new Set<() => void>();

function read(): FestivalReminders {
  if (storageUnavailable) return state;
  try {
    return parseReminders(window.localStorage.getItem(REMINDER_STORAGE));
  } catch {
    storageUnavailable = true;
    return state;
  }
}
function snapshot(): FestivalReminders {
  if (!initialized) {
    state = read();
    initialized = true;
  }
  return state;
}
function publish(next: FestivalReminders) {
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  state = next;
  for (const listener of listeners) listener();
}
function store(next: FestivalReminders) {
  try {
    window.localStorage.setItem(REMINDER_STORAGE, JSON.stringify(next));
  } catch {
    storageUnavailable = true;
    /* Preferences still work for this page if storage is unavailable. */
  }
  publish(next);
}
function onStorage(event: StorageEvent) {
  if (event.key === REMINDER_STORAGE || event.key === null) publish(read());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

export function useFestivalReminders() {
  return useSyncExternalStore(subscribe, snapshot);
}

/** Reading current storage before updating preserves changes made in other tabs. */
export function setFestivalReminder(id: string, enabled: boolean) {
  store(toggleReminder(read(), id, enabled));
}

/** Called only with the real live calendar; mark each notice seen before UI. */
export function consumeFestivalReminders(
  rows: readonly FestivalScheduleRow[],
): FestivalScheduleRow[] {
  const current = read();
  const next = updateReminders(current, rows);
  if (JSON.stringify(next.state) !== JSON.stringify(current)) store(next.state);
  else publish(next.state);
  return next.due;
}
