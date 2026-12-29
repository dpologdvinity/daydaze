// Pure, validated helpers for the dev panel's Go / World controls: recent
// jumps, named bookmarks (both persisted in localStorage), shareable URL
// builder, time scale clamping, and season date presets. Development only.

/** localStorage keys for the recent-jump list and the named bookmarks. */
export const RECENT_JUMPS_KEY = "daydaze:dev-recent-jumps";
export const BOOKMARKS_KEY = "daydaze:dev-bookmarks";
/** How many recent jumps are kept. */
export const MAX_RECENT_JUMPS = 8;

/** Dev time scale range and one-tap presets (multipliers; 1 = normal). Note the `?timescale=` URL flag itself only honors 0.02 to 1. */
export const MIN_TIME_SCALE = 0.1;
export const MAX_TIME_SCALE = 10;
export const TIME_SCALE_PRESETS: readonly number[] = [0.1, 0.5, 1, 2, 5, 10];

/** Dates that pick each season's look (`?date=YYYY-MM-DD`). */
export const SEASON_PRESETS: readonly { label: string; date: string }[] = [
  { label: "Spring", date: "2026-04-15" },
  { label: "Summer", date: "2026-07-15" },
  { label: "Autumn", date: "2026-10-20" },
  { label: "Winter", date: "2026-01-15" },
  { label: "Holiday", date: "2026-12-25" },
];

/** A place the player jumped to: a room, optionally an x, z position and yaw, and when. */
export type RecentJump = {
  label: string;
  room: string;
  x?: number;
  z?: number;
  yaw?: number;
  at: number;
};

/** A named saved spot: room, position, facing, and optionally the hour, weather and camera override. */
export type DevBookmark = {
  id: string;
  name: string;
  room: string;
  x: number;
  z: number;
  yaw: number;
  hour: number | null;
  weather: string | null;
  cam: string;
};

/** The world state buildShareUrl turns into URL flags. */
export type ShareUrlParams = {
  room?: string;
  x?: number;
  z?: number;
  yaw?: number;
  hour?: number | null;
  weather?: string | null;
  cam?: string | null;
  timescale?: number | null;
  date?: string | null;
};

/** Clamps a time scale multiplier into the supported dev range (0.1–10). */
export function clampTimeScale(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_TIME_SCALE, Math.max(MIN_TIME_SCALE, value));
}

/** Whether a string is a valid calendar YYYY-MM-DD date. */
export function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/** Formats an hour (e.g. 18.5) as "HH:MM" for the `?time=` URL parameter. */
export function formatHourParam(hour: number): string {
  const clamped = ((hour % 24) + 24) % 24;
  const totalMinutes = Math.round(clamped * 60);
  const hh = String(Math.floor(totalMinutes / 60) % 24).padStart(2, "0");
  const mm = String(totalMinutes % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** Parses a formatted player position like "12.3, 4.5" or "12.3,4.5" into x/z. */
export function parsePlayerPos(pos: string): { x: number; z: number } | null {
  const parts = pos.split(",").map((s) => Number(s.trim()));
  if (parts.length < 2) return null;
  const x = parts[0];
  const z = parts[parts.length - 1];
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return { x, z };
}

/** Type guard for a finite number. */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Narrows to a plain object (not an array). */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Dedupe key: the room and rounded position, or the room and label when it has no position. */
function jumpKey(
  entry: Pick<RecentJump, "room" | "x" | "z" | "label">,
): string {
  if (isFiniteNumber(entry.x) && isFiniteNumber(entry.z)) {
    return `${entry.room}:${Math.round(entry.x)}:${Math.round(entry.z)}`;
  }
  return `${entry.room}:${entry.label}`;
}

/** Parses saved recent jumps, dropping malformed entries and capping length. */
export function parseRecentJumps(raw: string | null): RecentJump[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: RecentJump[] = [];
  for (const item of parsed) {
    if (!isRecord(item)) continue;
    const label: unknown = item.label;
    const room: unknown = item.room;
    const at: unknown = item.at;
    if (
      typeof label !== "string" ||
      !label.trim() ||
      typeof room !== "string" ||
      !room.trim() ||
      !isFiniteNumber(at)
    ) {
      continue;
    }
    const entry: RecentJump = { label: label.trim(), room: room.trim(), at };
    if (isFiniteNumber(item.x)) entry.x = item.x;
    if (isFiniteNumber(item.z)) entry.z = item.z;
    if (isFiniteNumber(item.yaw)) entry.yaw = item.yaw;
    out.push(entry);
    if (out.length >= MAX_RECENT_JUMPS) break;
  }
  return out;
}

/** Prepends a recent jump, deduplicating matching entries and capping at 8. */
export function recordRecentJump(
  list: readonly RecentJump[],
  entry: Omit<RecentJump, "at"> & { at?: number },
): RecentJump[] {
  const next: RecentJump = {
    label: entry.label.trim() || entry.room,
    room: entry.room,
    ...(isFiniteNumber(entry.x) ? { x: entry.x } : {}),
    ...(isFiniteNumber(entry.z) ? { z: entry.z } : {}),
    ...(isFiniteNumber(entry.yaw) ? { yaw: entry.yaw } : {}),
    at: entry.at ?? Date.now(),
  };
  const key = jumpKey(next);
  const filtered = list.filter((item) => jumpKey(item) !== key);
  return [next, ...filtered].slice(0, MAX_RECENT_JUMPS);
}

/** Reads recent jumps from localStorage safely. */
export function loadRecentJumps(): RecentJump[] {
  try {
    return parseRecentJumps(localStorage.getItem(RECENT_JUMPS_KEY));
  } catch {
    return [];
  }
}

/** Writes recent jumps to localStorage safely. */
export function saveRecentJumps(list: readonly RecentJump[]): void {
  try {
    localStorage.setItem(
      RECENT_JUMPS_KEY,
      JSON.stringify(list.slice(0, MAX_RECENT_JUMPS)),
    );
  } catch {
    // storage full or blocked: panel keeps working in memory
  }
}

/** Parses saved bookmarks, dropping any malformed entries. */
export function parseBookmarks(raw: string | null): DevBookmark[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: DevBookmark[] = [];
  for (const item of parsed) {
    if (!isRecord(item)) continue;
    const { id, name, room, x, z, yaw, hour, weather, cam } = item;
    if (
      typeof id !== "string" ||
      !id.trim() ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof room !== "string" ||
      !room.trim() ||
      !isFiniteNumber(x) ||
      !isFiniteNumber(z) ||
      !isFiniteNumber(yaw)
    ) {
      continue;
    }
    out.push({
      id: id.trim(),
      name: name.trim(),
      room: room.trim(),
      x,
      z,
      yaw,
      hour: isFiniteNumber(hour) ? hour : null,
      weather: typeof weather === "string" && weather.trim() ? weather : null,
      cam: typeof cam === "string" ? cam : "",
    });
  }
  return out;
}

/** Adds a bookmark (generating an id if omitted), newest first. */
export function addBookmark(
  list: readonly DevBookmark[],
  entry: Omit<DevBookmark, "id"> & { id?: string },
): DevBookmark[] {
  const id =
    entry.id?.trim() ||
    `bm-${Date.now().toString(36)}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
  const name =
    entry.name.trim() ||
    `${entry.room} (${Math.round(entry.x)}, ${Math.round(entry.z)})`;
  const next: DevBookmark = {
    id,
    name,
    room: entry.room,
    x: entry.x,
    z: entry.z,
    yaw: entry.yaw,
    hour:
      entry.hour !== null && Number.isFinite(entry.hour) ? entry.hour : null,
    weather: entry.weather,
    cam: entry.cam,
  };
  return [next, ...list.filter((b) => b.id !== id)];
}

/** Removes the bookmark matching `id`. */
export function removeBookmark(
  list: readonly DevBookmark[],
  id: string,
): DevBookmark[] {
  return list.filter((b) => b.id !== id);
}

/** Reads bookmarks from localStorage safely. */
export function loadBookmarks(): DevBookmark[] {
  try {
    return parseBookmarks(localStorage.getItem(BOOKMARKS_KEY));
  } catch {
    return [];
  }
}

/** Writes bookmarks to localStorage safely. */
export function saveBookmarks(list: readonly DevBookmark[]): void {
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list));
  } catch {
    // storage full or blocked: panel keeps working in memory
  }
}

/** Up to 2 decimals, whole numbers bare ("3", "3.5", "3.25"). */
function roundShort(n: number): string {
  const s = n.toFixed(2);
  return s.endsWith(".00") ? String(Math.round(n)) : s.replace(/0$/, "");
}

/**
 * Builds a shareable query string (or full URL when `base` is given) for the
 * dev panel's current world state: room, position, yaw, hour, weather, cam
 * override, time scale, and season preview date.
 */
export function buildShareUrl(params: ShareUrlParams, base?: string): string {
  const qs = new URLSearchParams();
  if (params.room) qs.set("room", params.room);
  if (isFiniteNumber(params.x) && isFiniteNumber(params.z)) {
    qs.set("at", `${roundShort(params.x)},${roundShort(params.z)}`);
  }
  if (isFiniteNumber(params.yaw)) {
    qs.set("yaw", roundShort(params.yaw));
  }
  if (isFiniteNumber(params.hour)) {
    qs.set("time", formatHourParam(params.hour));
  }
  if (params.weather) {
    qs.set("weather", params.weather);
  }
  if (params.cam) {
    qs.set("cam", params.cam);
  }
  if (
    isFiniteNumber(params.timescale) &&
    Math.abs(params.timescale - 1) > 1e-4
  ) {
    qs.set("timescale", roundShort(clampTimeScale(params.timescale)));
  }
  if (params.date && isValidIsoDate(params.date)) {
    qs.set("date", params.date);
  }
  const query = qs.toString();
  if (!base) return query ? `?${query}` : "";
  const cleanBase = base.split("?")[0]?.split("#")[0] ?? base;
  return query ? `${cleanBase}?${query}` : cleanBase;
}
