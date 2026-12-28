// The fairground photo booth's approach, portrait poses and compact room relay.
import type { Vec2 } from "../core/walk.ts";
import { cleanBody, type BodyShape } from "./body.ts";

export const BOOTH_AT: Vec2 = [-10.5, -7.4];
export const BOOTH_WIDTH = 2.95;
export const BOOTH_DEPTH = 2.15;
export const BOOTH_APPROACH: Vec2 = [-7.9, -7.4];
export const COUNTDOWN_MS = 3000;
export const POSE_SEND_INTERVAL_MS = 600;
export const BOOTH_TIMEOUT_MS = 60_000;
export const CLOSED_SESSION_TTL_MS = 5 * 60_000;
export const MAX_CLOSED_SESSIONS = 64;
export const BOOTH_PLACE = "Amusement Park Photo Booth";
export const BOOTH_POSES = [
  { id: "pose-relaxed", label: "Relaxed" },
  { id: "pose-lean-back", label: "Lean back" },
  { id: "pose-looking-away", label: "Look away" },
  { id: "pose-thinking", label: "Thinking" },
] as const;
export type BoothPose = (typeof BOOTH_POSES)[number]["id"];

export function nearBooth(x: number, z: number): boolean {
  return Math.hypot(x - BOOTH_APPROACH[0], z - BOOTH_APPROACH[1]) <= 2;
}

export type BoothMessage =
  | { k: "booth-invite" | "booth-accept"; id: string; body: BodyShape }
  | { k: "booth-cancel"; id: string }
  | { k: "booth-pose"; id: string; pose: BoothPose }
  | { k: "booth-ready"; id: string; pose: BoothPose; seen: BoothPose }
  | { k: "booth-shutter"; id: string };

export function encodeBooth(message: BoothMessage): string {
  return JSON.stringify(message);
}

export function parseBooth(raw: string): BoothMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    typeof value !== "object" ||
    value === null ||
    !("k" in value) ||
    !("id" in value) ||
    typeof value.id !== "string" ||
    !/^[a-zA-Z0-9-]{1,48}$/.test(value.id)
  )
    return null;
  const { k, id } = value;
  if (k === "booth-cancel" || k === "booth-shutter") return { k, id };
  if (k === "booth-invite" || k === "booth-accept")
    return "body" in value ? { k, id, body: cleanBody(value.body) } : null;
  if ((k === "booth-pose" || k === "booth-ready") && "pose" in value) {
    const selected = value.pose;
    const pose = BOOTH_POSES.find((p) => p.id === selected)?.id;
    if (!pose) return null;
    if (k === "booth-pose") return { k, id, pose };
    const seenValue = "seen" in value ? value.seen : null;
    const seen = BOOTH_POSES.find((p) => p.id === seenValue)?.id;
    return seen ? { k, id, pose, seen } : null;
  }
  return null;
}

/** Both browsers start the full countdown on their own clock. The poses
 * stay fixed even if the relay arrives late or a device's clock is skewed. */
export function countdownAt(now: number): number {
  return now + COUNTDOWN_MS;
}

/** Re-selecting the current pose must not invalidate a friend's consent. */
export function changedPose(
  current: BoothPose,
  next: BoothPose,
  now: number,
  nextPoseAt: number,
) {
  if (current === next || now < nextPoseAt) return null;
  return {
    pose: next,
    otherReady: false,
    nextPoseAt: now + POSE_SEND_INTERVAL_MS,
  };
}

export function shutterDue(at: number | null, now: number): boolean {
  return at !== null && now >= at;
}

/** Build a stable key scoping a session ID to the sending peer. */
export function boothSessionKey(from: string, id: string): string {
  return `${from}\0${id}`;
}

function pruneClosedBooths(closed: Map<string, number>, now: number): void {
  for (const [key, expires] of closed) {
    if (now >= expires) closed.delete(key);
  }
}

/** Remember a declined, cancelled, rejected, or completed session ID with bounded retention. */
export function rememberClosedBooth(
  closed: Map<string, number>,
  from: string,
  id: string,
  now: number,
): void {
  pruneClosedBooths(closed, now);
  const key = boothSessionKey(from, id);
  // Refresh insertion order so eviction drops the oldest entry first.
  closed.delete(key);
  closed.set(key, now + CLOSED_SESSION_TTL_MS);
  while (closed.size > MAX_CLOSED_SESSIONS) {
    const oldest = closed.keys().next().value;
    if (oldest === undefined) break;
    closed.delete(oldest);
  }
}

/** Return true when a delayed invitation matches a recently closed session. */
export function isClosedBooth(
  closed: Map<string, number>,
  from: string,
  id: string,
  now: number,
): boolean {
  pruneClosedBooths(closed, now);
  const expires = closed.get(boothSessionKey(from, id));
  return expires !== undefined && now < expires;
}
