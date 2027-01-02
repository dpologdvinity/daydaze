// Bounded activity messages shared by the client and room server. Objectives
// are deliberately absent from the command union: only the room verifies them.
import type { Vec2 } from "../game/core/walk.ts";

export const ACTIVITY_MODE = "museum-relay";
export const ACTIVITY_ROLES = ["west-gallery", "east-gallery"] as const;
export const ACTIVITY_CHECKPOINTS: Record<
  (typeof ACTIVITY_ROLES)[number],
  Vec2
> = {
  "west-gallery": [-3, 0],
  "east-gallery": [3, 0],
};
export const ACTIVITY_DURATION_MS = 30_000;
type Role = (typeof ACTIVITY_ROLES)[number];
type Ref = { epoch: string; id: number; round: number };
export type ActivityCommand =
  | { action: "sync" }
  | { action: "open"; mode: typeof ACTIVITY_MODE }
  | (Ref &
      (
        | { action: "join" | "decline" | "start" | "cancel" | "rematch" }
        | { action: "invite"; to: string }
        | { action: "role"; role: Role }
        | { action: "ready"; ready: boolean }
      ));

type Member = {
  id: string;
  role: string | null;
  ready: boolean;
  completed: boolean;
};
/** Shared wire snapshot; the generic server registry also supports other modes. */
export type ActivitySnapshot = {
  id: number;
  round: number;
  mode: string;
  host: string;
  phase: "lobby" | "running" | "finished";
  deadline: number;
  members: Member[];
  result: "completed" | "timed-out" | null;
};
export type ActivityInvitation = {
  id: number;
  round: number;
  mode: string;
  from: string;
  expires: number;
};
export type ActivityState = {
  epoch: string;
  session: ActivitySnapshot | null;
  invite: ActivityInvitation | null;
};
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function positive(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
function text(value: unknown, max: number): value is string {
  return (
    typeof value === "string" && value.length <= max && value.trim().length > 0
  );
}
export function isActivityRole(value: unknown): value is Role {
  return value === "west-gallery" || value === "east-gallery";
}
export function decodeActivityCommand(value: unknown): ActivityCommand | null {
  if (!record(value)) return null;
  const { action, epoch, id, round } = value;
  if (action === "sync") return { action };
  if (action === "open")
    return value.mode === ACTIVITY_MODE
      ? { action, mode: ACTIVITY_MODE }
      : null;
  if (!text(epoch, 64) || !positive(id) || !positive(round)) return null;
  const ref = { epoch, id, round };
  switch (action) {
    case "join":
    case "decline":
    case "start":
    case "cancel":
    case "rematch":
      return { ...ref, action };
    case "invite":
      return text(value.to, 32) ? { ...ref, action, to: value.to } : null;
    case "role":
      return isActivityRole(value.role)
        ? { ...ref, action, role: value.role }
        : null;
    case "ready":
      return typeof value.ready === "boolean"
        ? { ...ref, action, ready: value.ready }
        : null;
    default:
      return null;
  }
}
function snapshot(value: unknown): ActivitySnapshot | null {
  if (!record(value)) return null;
  const { id, round, mode, host, phase, deadline, result } = value;
  if (
    !positive(id) ||
    !positive(round) ||
    mode !== ACTIVITY_MODE ||
    !text(host, 32) ||
    !positive(deadline) ||
    (phase !== "lobby" && phase !== "running" && phase !== "finished") ||
    (result !== null && result !== "completed" && result !== "timed-out") ||
    (phase === "finished") !== (result !== null) ||
    !Array.isArray(value.members) ||
    value.members.length < 1 ||
    value.members.length > ACTIVITY_ROLES.length
  )
    return null;
  const members = decodeMembers(value.members);
  if (!members || !members.some((m) => m.id === host)) return null;
  return { id, round, mode, host, phase, deadline, members, result };
}
function decodeMembers(entries: unknown[]): Member[] | null {
  const members: Member[] = [];
  for (const item of entries) {
    if (!record(item)) return null;
    const { id, role, ready, completed } = item;
    if (
      !text(id, 32) ||
      (role !== null && !isActivityRole(role)) ||
      typeof ready !== "boolean" ||
      typeof completed !== "boolean" ||
      members.some((m) => m.id === id || (role !== null && m.role === role))
    )
      return null;
    members.push({ id, role, ready, completed });
  }
  return members;
}
function invitation(value: unknown): ActivityInvitation | null {
  if (!record(value)) return null;
  const { id, round, mode, from, expires } = value;
  return positive(id) &&
    positive(round) &&
    mode === ACTIVITY_MODE &&
    text(from, 32) &&
    positive(expires)
    ? { id, round, mode, from, expires }
    : null;
}
export function decodeActivityState(value: unknown): ActivityState | null {
  if (!record(value) || !text(value.epoch, 64)) return null;
  const session = snapshot(value.session);
  const invite = invitation(value.invite);
  if (
    (!session && value.session !== null) ||
    (!invite && value.invite !== null) ||
    (session && invite)
  )
    return null;
  return { epoch: value.epoch, session, invite };
}
