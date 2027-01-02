// Read-only client projection of the room-owned Museum Relay activity. The
// server alone advances role objectives and awards a result; commands carry
// only the authoritative epoch, session id and round plus a lobby intent.
import type { RoomId } from "../game/core/roomTypes.ts";
import { walkInAt } from "../game/city/buildings/walkIns.ts";
import {
  ACTIVITY_MODE,
  ACTIVITY_ROLES,
  isActivityRole,
  type ActivityCommand,
  type ActivityInvitation,
  type ActivitySnapshot,
  type ActivityState,
} from "./activityProtocol.ts";

export type RelayRole = (typeof ACTIVITY_ROLES)[number];
type Member = ActivitySnapshot["members"][number];
export type RelayContext = {
  transport: RoomId | null;
  venue: RoomId;
  connected: boolean;
  self: string | null;
  now: number;
};
export type RelayView =
  | { kind: "unavailable"; reason: "connection" | "location" }
  | { kind: "idle"; self: string }
  | {
      kind: "invite";
      self: string;
      epoch: string;
      invite: ActivityInvitation;
      seconds: number;
    }
  | {
      kind: "lobby" | "running" | "finished";
      self: string;
      epoch: string;
      session: ActivitySnapshot;
      member: Member;
      seconds: number;
    };

/** The museum is a walk-in, and the server validates its ground floor in
 * the city copy. A standalone debug room is never a real relay venue. */
export function relayView(
  context: RelayContext,
  state: ActivityState | null,
): RelayView {
  const { transport, venue, connected, self, now } = context;
  if (transport !== "city" || venue !== "museum")
    return { kind: "unavailable", reason: "location" };
  if (!connected || !self) return { kind: "unavailable", reason: "connection" };
  if (state?.invite)
    return {
      kind: "invite",
      self,
      epoch: state.epoch,
      invite: state.invite,
      seconds: Math.max(0, Math.ceil((state.invite.expires - now) / 1000)),
    };
  const session = state?.session;
  const member = session?.members.find((m) => m.id === self);
  if (!state || !session || !member) return { kind: "idle", self };
  return {
    kind: session.phase,
    self,
    epoch: state.epoch,
    session,
    member,
    seconds: Math.max(0, Math.ceil((session.deadline - now) / 1000)),
  };
}

/** Only server-visible position/profile records are eligible for suggestions.
 * The server rechecks membership, mutual blocking and floor on invitation. */
export function relayPeers(
  peers: Iterable<{
    id: string;
    name: string | null;
    next: { x: number; z: number } | null;
  }>,
  self: string | null,
  muted: readonly string[],
): { id: string; name: string }[] {
  return Array.from(peers)
    .filter(
      (p) =>
        p.id !== self &&
        !muted.includes(p.id) &&
        p.next &&
        walkInAt(p.next.x, p.next.z)?.venue === "museum",
    )
    .map((p) => ({ id: p.id, name: p.name ?? "Visitor" }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
export type RelayIntent =
  | {
      action:
        "sync" | "open" | "join" | "decline" | "start" | "cancel" | "rematch";
    }
  | { action: "invite"; to: string }
  | { action: "role"; role: RelayRole }
  | { action: "ready"; ready: boolean };

/** Local guards mirror the server's controls, without claiming acceptance.
 * A stale request is harmless because its exact reference travels with it. */
export function relayCommand(
  view: RelayView,
  intent: RelayIntent,
  eligiblePeerIds: readonly string[],
): ActivityCommand | null {
  if (view.kind === "unavailable") return null;
  if (intent.action === "sync") return { action: "sync" };
  if (view.kind === "idle")
    return intent.action === "open"
      ? { action: "open", mode: ACTIVITY_MODE }
      : null;
  if (view.kind === "invite") {
    if (
      intent.action === "decline" ||
      (intent.action === "join" && view.seconds > 0)
    )
      return {
        action: intent.action,
        epoch: view.epoch,
        id: view.invite.id,
        round: view.invite.round,
      };
    return null;
  }
  const { session, member, self, epoch } = view;
  const ref = { epoch, id: session.id, round: session.round };
  if (intent.action === "cancel") return { ...ref, action: "cancel" };
  if (view.seconds === 0) return null;
  const host = session.host === self;
  if (view.kind === "finished")
    return host && intent.action === "rematch"
      ? { ...ref, action: "rematch" }
      : null;
  if (view.kind !== "lobby") return null;
  switch (intent.action) {
    case "invite":
      return host &&
        session.members.length < ACTIVITY_ROLES.length &&
        intent.to !== self &&
        eligiblePeerIds.includes(intent.to) &&
        !session.members.some((m) => m.id === intent.to)
        ? { ...ref, ...intent }
        : null;
    case "role":
      return !session.members.some(
        (m) => m.id !== self && m.role === intent.role,
      ) && member.role !== intent.role
        ? { ...ref, ...intent }
        : null;
    case "ready":
      return isActivityRole(member.role) && member.ready !== intent.ready
        ? { ...ref, ...intent }
        : null;
    case "start":
      return host &&
        session.members.length === ACTIVITY_ROLES.length &&
        session.members.every((m) => m.ready && isActivityRole(m.role))
        ? { ...ref, action: "start" }
        : null;
    default:
      return null;
  }
}

/** Quiet museum sounds follow changes in verified state, never a local timer
 * or a reported position. Repeated snapshots of a round stay silent. */
export function relaySoundCue(
  previous: RelayView,
  next: RelayView,
): "trail-start" | "note-collect" | "close" | null {
  if (next.kind !== "running" && next.kind !== "finished") return null;
  const sameRound =
    (previous.kind === "running" || previous.kind === "finished") &&
    previous.epoch === next.epoch &&
    previous.session.id === next.session.id &&
    previous.session.round === next.session.round;
  if (next.kind === "finished")
    return sameRound && previous.kind === "finished"
      ? null
      : next.session.result === "completed"
        ? "note-collect"
        : "close";
  if (!sameRound) return "trail-start";
  return next.member.completed &&
    previous.kind === "running" &&
    !previous.member.completed
    ? "note-collect"
    : null;
}
