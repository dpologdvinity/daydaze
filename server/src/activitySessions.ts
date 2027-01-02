// Server-owned small-group activity lifecycle. Room adapters supply a clock,
// live peer/venue eligibility and validated objective completions. No client
// score or client clock is accepted by this state machine.

import type {
  ActivityInvitation,
  ActivitySnapshot,
} from "../../src/net/activityProtocol.ts";

const INVITE_MS = 30_000;
const LOBBY_MS = 120_000;
const RESULTS_MS = 60_000;
const MAX_PLAYERS = 8;

/** A trusted, server-registered activity mode. Each role has one slot. */
export type ActivityMode = {
  id: string;
  roles: readonly string[];
  minimumPlayers: number;
  durationMs: number;
};
/** Detached snapshot returned to members. */
export type ActivityView = ActivitySnapshot;
type Activity = {
  view: ActivityView;
  mode: ActivityMode;
  invites: Map<string, number>;
};

/** A room-copy-local registry. The eligibility callback must enforce both
 * players' current venue/floor, mutual blocks and live room membership.
 * Room adapters call tick on their clock and depart on socket replacement or
 * removal. Objective adapters alone call completeObjective after validation. */
export class ActivitySessions {
  private readonly modes = new Map<string, ActivityMode>();
  private readonly sessions = new Map<number, Activity>();
  private readonly memberships = new Map<string, number>();
  private nextId = 1;
  private readonly now: () => number;
  private readonly canMeet: (a: string, b: string) => boolean;

  constructor(
    modes: readonly ActivityMode[],
    now: () => number,
    canMeet: (a: string, b: string) => boolean,
  ) {
    this.now = now;
    this.canMeet = canMeet;
    for (const mode of modes) {
      if (
        !mode.id ||
        this.modes.has(mode.id) ||
        !Number.isInteger(mode.minimumPlayers) ||
        mode.minimumPlayers < 2 ||
        mode.roles.length < mode.minimumPlayers ||
        mode.roles.length > MAX_PLAYERS ||
        new Set(mode.roles).size !== mode.roles.length ||
        mode.roles.some((role) => !role) ||
        !Number.isSafeInteger(mode.durationMs) ||
        mode.durationMs <= 0
      )
        throw new TypeError("Invalid activity mode");
      this.modes.set(mode.id, { ...mode, roles: [...mode.roles] });
    }
  }

  /** Returns a new lobby only for a registered mode and an idle player. */
  open(host: string, modeId: string): ActivityView | null {
    this.tick();
    const mode = this.modes.get(modeId);
    if (!host || !mode || this.memberships.has(host)) return null;
    const id = this.nextId++;
    const view: ActivityView = {
      id,
      round: 1,
      mode: mode.id,
      host,
      phase: "lobby",
      deadline: this.now() + LOBBY_MS,
      members: [{ id: host, role: null, ready: false, completed: false }],
      result: null,
    };
    this.sessions.set(id, { view, mode, invites: new Map() });
    this.memberships.set(host, id);
    return this.copy(view);
  }

  /** Holds only a bounded number of invitations. Invitations are scoped to
   * this round and expire even if a client never responds. */
  invite(host: string, id: number, round: number, target: string): boolean {
    const activity = this.current(id, round);
    if (
      !activity ||
      activity.view.host !== host ||
      activity.view.phase !== "lobby" ||
      !target ||
      this.memberships.has(target) ||
      activity.view.members.length >= activity.mode.roles.length ||
      !this.eligible(activity, target)
    )
      return false;
    if (activity.invites.has(target)) return true;
    if (this.inviteFor(target)) return false;
    if (
      activity.invites.size >=
      activity.mode.roles.length - activity.view.members.length
    )
      return false;
    activity.invites.set(target, this.now() + INVITE_MS);
    return true;
  }

  /** The target can see and decline only their own invitation. */
  inviteFor(player: string): ActivityInvitation | null {
    this.tick();
    for (const activity of this.sessions.values()) {
      const expires = activity.invites.get(player);
      if (expires !== undefined) {
        const { id, round, mode, host } = activity.view;
        return { id, round, mode, from: host, expires };
      }
    }
    return null;
  }

  decline(player: string, id: number, round: number): boolean {
    return this.current(id, round)?.invites.delete(player) ?? false;
  }

  /** The target must accept their own outstanding invitation; a host cannot
   * add a player directly and a late arrival cannot join a running round. */
  join(player: string, id: number, round: number): boolean {
    const activity = this.current(id, round);
    if (
      !activity ||
      activity.view.phase !== "lobby" ||
      !activity.invites.has(player) ||
      this.memberships.has(player) ||
      activity.view.members.length >= activity.mode.roles.length ||
      !this.eligible(activity, player)
    )
      return false;
    activity.invites.delete(player);
    activity.view.members.push({
      id: player,
      role: null,
      ready: false,
      completed: false,
    });
    // A changing team must consent again before the host can start.
    for (const member of activity.view.members) member.ready = false;
    this.memberships.set(player, id);
    return true;
  }

  selectRole(player: string, id: number, round: number, role: string): boolean {
    const activity = this.current(id, round);
    if (
      !activity ||
      activity.view.phase !== "lobby" ||
      !activity.mode.roles.includes(role)
    )
      return false;
    const member = activity.view.members.find((m) => m.id === player);
    if (
      !member ||
      activity.view.members.some((m) => m.id !== player && m.role === role)
    )
      return false;
    if (member.role !== role) {
      member.role = role;
      member.ready = false;
    }
    return true;
  }

  setReady(player: string, id: number, round: number, ready: boolean): boolean {
    const activity = this.current(id, round);
    if (!activity || activity.view.phase !== "lobby") return false;
    const member = activity.view.members.find((m) => m.id === player);
    if (!member || (ready && !member.role)) return false;
    member.ready = ready;
    return true;
  }

  /** Late invites are discarded. Only the leader can start an all-ready team
   * meeting the mode minimum and the trusted clock decides its deadline. */
  start(host: string, id: number, round: number): boolean {
    const activity = this.current(id, round);
    if (
      !activity ||
      activity.view.host !== host ||
      activity.view.phase !== "lobby" ||
      activity.view.members.length < activity.mode.minimumPlayers ||
      activity.view.members.some((m) => !m.ready || !m.role)
    )
      return false;
    activity.view.phase = "running";
    activity.view.deadline = this.now() + activity.mode.durationMs;
    activity.invites.clear();
    return true;
  }

  /** Trusted objective-adapter callback, NEVER a relayed client action.
   * Rejects stale rounds, wrong role, outsiders and duplicate completions. */
  completeObjective(
    player: string,
    id: number,
    round: number,
    role: string,
  ): boolean {
    const activity = this.current(id, round);
    if (!activity || activity.view.phase !== "running") return false;
    const member = activity.view.members.find((m) => m.id === player);
    if (!member || member.role !== role || member.completed) return false;
    member.completed = true;
    if (activity.view.members.every((m) => m.completed))
      this.finish(activity, "completed");
    return true;
  }

  /** Starts a fresh lobby with the same participants and role choices. No one
   * consents to the next round until they explicitly set ready again. */
  rematch(host: string, id: number, round: number): boolean {
    const activity = this.current(id, round);
    if (
      !activity ||
      activity.view.host !== host ||
      activity.view.phase !== "finished"
    )
      return false;
    activity.view.round++;
    activity.view.phase = "lobby";
    activity.view.deadline = this.now() + LOBBY_MS;
    activity.view.result = null;
    for (const member of activity.view.members) {
      member.ready = false;
      member.completed = false;
    }
    return true;
  }

  /** A participant can cancel their own session at any phase. */
  cancel(player: string, id: number, round: number): boolean {
    const activity = this.current(id, round);
    if (!activity || this.memberships.get(player) !== id) return false;
    this.remove(activity);
    return true;
  }

  /** Disconnect or venue departure cancels rather than leaving an absent
   * player in a ready role. An explicit new invitation permits a retry. */
  depart(player: string): void {
    const id = this.memberships.get(player);
    const activity = id === undefined ? undefined : this.sessions.get(id);
    if (activity) this.remove(activity);
    for (const other of this.sessions.values()) other.invites.delete(player);
  }

  view(player: string): ActivityView | null {
    this.tick();
    const id = this.memberships.get(player);
    const activity = id === undefined ? undefined : this.sessions.get(id);
    return activity ? this.copy(activity.view) : null;
  }

  /** Hosts can tick without inbound traffic to time out a round. Membership
   * eligibility is rechecked before every mutation and snapshot as well. */
  tick(): void {
    const now = this.now();
    for (const activity of this.sessions.values()) {
      const { view } = activity;
      if (
        view.members.some((member, index) =>
          view.members
            .slice(index + 1)
            .some((other) => !this.canMeet(member.id, other.id)),
        )
      ) {
        this.remove(activity);
        continue;
      }
      for (const [player, expiry] of activity.invites) {
        if (
          now >= expiry ||
          this.memberships.has(player) ||
          !this.eligible(activity, player)
        )
          activity.invites.delete(player);
      }
      if (now < view.deadline) continue;
      if (view.phase === "running") this.finish(activity, "timed-out");
      else this.remove(activity);
    }
  }

  private current(id: number, round: number): Activity | undefined {
    this.tick();
    const activity = this.sessions.get(id);
    return activity?.view.round === round ? activity : undefined;
  }

  private eligible(activity: Activity, player: string): boolean {
    return activity.view.members.every((member) =>
      this.canMeet(member.id, player),
    );
  }

  private finish(
    activity: Activity,
    result: NonNullable<ActivityView["result"]>,
  ): void {
    activity.view.phase = "finished";
    activity.view.result = result;
    activity.view.deadline = this.now() + RESULTS_MS;
  }

  private remove(activity: Activity): void {
    for (const member of activity.view.members)
      this.memberships.delete(member.id);
    this.sessions.delete(activity.view.id);
  }

  private copy(view: ActivityView): ActivityView {
    return { ...view, members: view.members.map((member) => ({ ...member })) };
  }
}
