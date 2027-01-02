// Entry requests shared by the museum exhibit controls and peer cards. The
// panel owns the authoritative snapshot; the scene gets only the current
// player's assigned checkpoint and a normal walk target callback.
import { createStore } from "../rooms/shared/store.ts";
import type { RelayRole } from "../../net/museumRelay.ts";
export const museumRelay = createStore<{
  open: boolean;
  target: string | null;
}>({ open: false, target: null });
export function openMuseumRelay(target: string | null = null) {
  museumRelay.set({ open: true, target });
}
export function closeMuseumRelay() {
  museumRelay.set({ open: false, target: null });
}
export const relayScene = createStore<{
  role: RelayRole | null;
  completed: boolean;
  walk: (() => void) | null;
}>({ role: null, completed: false, walk: null });
