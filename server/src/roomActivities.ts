// Room-copy activity adapter: checks physical access, advances objectives from
// accepted positions and sends snapshots only to participants or invitees.
import type { Vec2 } from "../../src/game/core/walk.ts";
import {
  ACTIVITY_CHECKPOINTS,
  ACTIVITY_DURATION_MS,
  ACTIVITY_MODE,
  ACTIVITY_ROLES,
  isActivityRole,
  type ActivityCommand,
  type ActivityState,
} from "../../src/net/activityProtocol.ts";
import { ActivitySessions } from "./activitySessions.ts";

export class RoomActivities {
  private readonly epoch = crypto.randomUUID();
  private readonly sessions: ActivitySessions;
  /** Only active participants and invitees need automatic updates. */
  private readonly sent = new Map<string, string>();

  private readonly location: (id: string) => Vec2 | null;
  private readonly send: (id: string, state: ActivityState) => void;

  constructor(
    now: () => number,
    location: (id: string) => Vec2 | null,
    canMeet: (a: string, b: string) => boolean,
    send: (id: string, state: ActivityState) => void,
  ) {
    this.location = location;
    this.send = send;
    this.sessions = new ActivitySessions(
      [
        {
          id: ACTIVITY_MODE,
          roles: ACTIVITY_ROLES,
          minimumPlayers: 2,
          durationMs: ACTIVITY_DURATION_MS,
        },
      ],
      now,
      (a, b) => !!location(a) && !!location(b) && canMeet(a, b),
    );
  }

  handle(id: string, command: ActivityCommand): void {
    if (command.action === "sync") {
      this.publish(id, true);
      return;
    }
    if (this.location(id)) {
      const s = this.sessions;
      if (command.action === "open") s.open(id, command.mode);
      else if (command.epoch === this.epoch) {
        const { id: session, round } = command;
        switch (command.action) {
          case "invite":
            if (s.invite(id, session, round, command.to))
              this.publish(command.to);
            break;
          case "join":
            s.join(id, session, round);
            break;
          case "decline":
            s.decline(id, session, round);
            break;
          case "role":
            s.selectRole(id, session, round, command.role);
            break;
          case "ready":
            s.setReady(id, session, round, command.ready);
            break;
          case "start":
            s.start(id, session, round);
            break;
          case "cancel":
            s.cancel(id, session, round);
            break;
          case "rematch":
            s.rematch(id, session, round);
            break;
        }
      }
    }
    this.publish(id, true);
    this.tick();
  }

  /** Called only after RoomCore accepts a movement update. */
  observe(id: string): void {
    if (!this.sent.has(id)) return;
    const point = this.location(id);
    if (!point) this.sessions.depart(id);
    else {
      const view = this.sessions.view(id);
      const member = view?.members.find((m) => m.id === id);
      if (view?.phase === "running" && member && isActivityRole(member.role)) {
        const [x, z] = ACTIVITY_CHECKPOINTS[member.role];
        if (Math.hypot(point[0] - x, point[1] - z) <= 1.25)
          this.sessions.completeObjective(id, view.id, view.round, member.role);
      }
    }
    this.tick();
  }

  depart(id: string): void {
    this.sent.delete(id);
    this.sessions.depart(id);
    this.tick();
  }

  /** Movement heartbeats drive timeout updates even for stationary players. */
  tick(): void {
    if (!this.sent.size) return;
    this.sessions.tick();
    for (const id of this.sent.keys()) this.publish(id);
  }

  private publish(id: string, force = false): void {
    const session = this.sessions.view(id);
    const invite = this.sessions.inviteFor(id);
    const state = { epoch: this.epoch, session, invite };
    const previous = this.sent.get(id);
    const serialized = JSON.stringify(state);
    if (previous === serialized && !force) return;
    // Cache before sending: a failed send may synchronously disconnect a player.
    if (session || invite) this.sent.set(id, serialized);
    else this.sent.delete(id);
    if (force || previous !== undefined || session || invite)
      this.send(id, state);
  }
}
