// The photo album's snapshots: a small thumbnail of each "Take a photo",
// newest first, with space reserved for framed photos on this device.
// Images are too big for the save (and its 64 KB cloud copy), so they stay
// here (localStorage), shared with other open tabs; the album's places visited
// are in the save (collections.ts). Everything read back is validated.

import { createStore } from "./rooms/shared/store.ts";

/** One snapshot: a JPEG or PNG data URL, where it was taken, and when. */
export type Snap = {
  src: string;
  place: string;
  /** Capture time in ms since the epoch; orders the album, newest first. */
  at: number;
  /** Photo-booth shot id: de-duplicates a shot filed twice. Absent on legacy snaps. */
  id?: string;
  /** On the wall of framed photos. Undefined until the player first picks any. */
  framed?: boolean;
};

/** How many snapshots the album keeps in all (framed ones included). */
export const SNAP_LIMIT = 12;
/** How many of those can hang framed on the wall at once. */
export const FRAME_LIMIT = 6;
/** localStorage key; bump the suffix if the stored shape changes. */
const KEY = "daydaze-album-v1";

/** Accepts only data-URL JPEG/PNG images with a safe id: what this module wrote. */
const isSnap = (v: unknown): v is Snap =>
  typeof v === "object" &&
  v !== null &&
  "src" in v &&
  typeof v.src === "string" &&
  /^data:image\/(jpeg|png);base64,/.test(v.src) &&
  "place" in v &&
  typeof v.place === "string" &&
  "at" in v &&
  typeof v.at === "number" &&
  Number.isFinite(v.at) &&
  (!("framed" in v) || typeof v.framed === "boolean") &&
  (!("id" in v) ||
    (typeof v.id === "string" && /^[a-zA-Z0-9-]{1,48}$/.test(v.id)));

/** Stored snapshots, keeping only well-formed ones (images we made). */
export function parseSnaps(raw: string | null): Snap[] {
  if (raw === null) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? trimSnaps(value.filter(isSnap)) : [];
  } catch {
    return [];
  }
}

/** The album with `snap` added first, trimmed to SNAP_LIMIT; a repeat of a known `id` leaves it as is. */
export const addSnap = (album: readonly Snap[], snap: Snap): Snap[] =>
  snap.id && album.some((s) => s.id === snap.id)
    ? [...album]
    : trimSnaps([snap, ...album]);

/** Identity of a snap for merging: its booth id, else a fingerprint of its fields. */
const snapKey = (snap: Snap): string =>
  snap.id
    ? `booth:${snap.id}`
    : `legacy:${snap.at}:${snap.place.length}:${snap.place}:${snap.src}`;

/**
 * Keeps at most SNAP_LIMIT snaps in order: up to FRAME_LIMIT framed ones first
 * claim places, the newest others fill the rest, and a framed snap that lost
 * its place is un-framed. `album` must be newest first.
 */
function trimSnaps(album: readonly Snap[]): Snap[] {
  const selected = new Set(
    album.filter((snap) => snap.framed).slice(0, FRAME_LIMIT),
  );
  const recent = album
    .filter((snap) => !selected.has(snap))
    .slice(0, SNAP_LIMIT - selected.size);
  const kept = new Set([...selected, ...recent]);
  return album
    .filter((snap) => kept.has(snap))
    .map((snap) => {
      if (!snap.framed || selected.has(snap)) return snap;
      const next = { ...snap };
      next.framed = false;
      return next;
    });
}

/** The photos for the wall: the framed ones, or the whole album until the player has picked any (`framed` unset on every snap). */
export function framedSnaps(album: readonly Snap[]): readonly Snap[] {
  const framed = album.filter((snap) => snap.framed);
  return album.some((snap) => snap.framed !== undefined) ? framed : album;
}

/** Frames or un-frames `target` (matched by snapKey); returns `album` itself when nothing changes, including a frame past FRAME_LIMIT. */
export function setSnapFramed(
  album: Snap[],
  target: Snap,
  framed: boolean,
): Snap[] {
  const key = snapKey(target);
  const index = album.findIndex((snap) => snapKey(snap) === key);
  const snap = album[index];
  if (!snap || !!snap.framed === framed) return album;
  if (framed && album.filter((entry) => entry.framed).length >= FRAME_LIMIT)
    return album;
  const next = { ...snap };
  if (framed) next.framed = true;
  else next.framed = false;
  return album.map((entry, i) => (i === index ? next : entry));
}

/** Preserve stored captures and merge distinct local entries in date order. */
export function mergeSnaps(
  stored: readonly Snap[],
  local: readonly Snap[],
): Snap[] {
  const entries = new Map<string, Snap>();
  for (const snap of [...stored, ...local]) {
    const key = snapKey(snap);
    if (!entries.has(key)) entries.set(key, snap);
  }
  return trimSnaps(
    [...entries.entries()]
      .sort(([aKey, a], [bKey, b]) => b.at - a.at || aKey.localeCompare(bKey))
      .map(([, snap]) => snap),
  );
}

/** The stored album, or empty when storage is missing or unreadable. */
function read(): Snap[] {
  try {
    return parseSnaps(localStorage.getItem(KEY));
  } catch {
    return []; // no storage (private mode): an empty album
  }
}

/** The snapshots, for the album panel. */
export const snaps = createStore<{ list: Snap[]; loaded: boolean }>({
  list: [],
  loaded: false,
});

/** Saves the album; false when storage is full or blocked. */
function write(list: Snap[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    // full or blocked storage: the album keeps it for this visit only
    return false;
  }
}

/** Whether the cross-tab `storage` listener is installed (once per page). */
let listening = false;
/** Reconciles this tab with a change another tab made to the stored album. */
function syncSnaps(event: StorageEvent): void {
  if (event.key !== KEY && event.key !== null) return;
  let raw: string | null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return;
  }
  const latest = parseSnaps(raw);
  // A delayed event must never resurrect a deleted album or erase a newer one.
  if (raw === null || event.newValue === null) {
    snaps.set({ list: latest, loaded: true });
    return;
  }
  // A simultaneous write may already have replaced the event's value. Merge
  // both values and the current tab so the two writers converge on one album.
  const list = mergeSnaps(
    latest,
    mergeSnaps(parseSnaps(event.newValue), snaps.get().list),
  );
  snaps.set({ list, loaded: true });
  if (JSON.stringify(latest) !== JSON.stringify(list)) write(list);
}

/** Load the album and keep other tabs' photos visible while this one is open. */
export function loadSnaps(): void {
  if (!listening && typeof window !== "undefined") {
    window.addEventListener("storage", syncSnaps);
    listening = true;
  }
  if (!snaps.get().loaded) snaps.set({ list: read(), loaded: true });
}

/** Files a new snapshot in the album and on this device; false when the write failed (it stays for this visit). */
export function keepSnap(snap: Snap): boolean {
  loadSnaps();
  const list = addSnap(mergeSnaps(read(), snaps.get().list), snap);
  snaps.set({ list, loaded: true });
  return write(list);
}

/** Frames or un-frames a snap, starting from the latest album (other tabs' photos merged in) and saving the result. */
export function frameSnap(snap: Snap, framed: boolean): void {
  loadSnaps();
  const current = mergeSnaps(read(), snaps.get().list);
  const list = setSnapFramed(current, snap, framed);
  snaps.set({ list, loaded: true });
  write(list);
}
