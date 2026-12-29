// The RoomInstance Durable Object: one hibernating WebSocket host per room
// copy or apartment. The rules live in `roomCore.ts`; this adapter only wires
// sockets, identity and the Directory to them. Trust boundary: the gateway
// (index.ts) authenticates the player and forwards the identity in
// IDENTITY_HEADER; this object trusts only that header and the validated
// attachment kept on each socket, never anything the browser sends directly.
// SQLite table `pending_courier_milestones` holds courier checkpoints whose D1
// write failed, so they survive hibernation and restarts.

import { DurableObject } from "cloudflare:workers";
import {
  CourierTracker,
  type CourierMilestone,
  type PendingCourierMilestone,
} from "../courierTracker.ts";
import { shouldFlushRestoredRoom, shouldReportRoom } from "../directoryCore.ts";
import type {
  ActiveCourierWatch,
  ObservedCourierMilestones,
} from "../progressCore.ts";
import {
  loadActiveCourierContracts,
  recordCourierMilestone,
} from "../progressStore.ts";
import {
  CLOSE_CODES,
  REPORT_CHAT_LINES,
  RoomCore,
  type ChatLine,
  type CloseReason,
} from "../roomCore.ts";
import { matchRoute } from "../routes.ts";
import {
  parseAttachment,
  parseIdentity,
  parseLookParam,
  type Attachment,
  type RoomCopy,
} from "../validation.ts";

/** Set by the gateway Worker only; clients never reach this object directly. */
export const IDENTITY_HEADER = "X-Daydaze-Identity";
/** Name of the single Directory Durable Object that tracks every room copy. */
export const DIRECTORY_NAME = "world";
// Cloudflare Durable Object WebSocket attachments are capped at 2,048 bytes.
const MAX_ATTACHMENT_BYTES = 2048;
const encoder = new TextEncoder();
/** Retry delay (ms) for flushing durable courier milestones after a D1 error. */
const COURIER_RETRY_ALARM_MS = 15_000;

/** Type guard for the milestone column read back from SQLite. */
function isCourierMilestone(value: unknown): value is CourierMilestone {
  return value === "pickup" || value === "drop";
}

/** Field-wise equality of two stored poses, so unchanged ones skip a rewrite. */
function sameEntity(a: Attachment["entity"], b: Attachment["entity"]): boolean {
  if (!a || !b) return a === b;
  return (
    a.id === b.id &&
    a.x === b.x &&
    a.z === b.z &&
    a.yaw === b.yaw &&
    a.action === b.action &&
    a.timestamp === b.timestamp
  );
}

/** The Durable Object name of one room copy. */
export function roomObjectName(roomId: string, copy: number): string {
  return `${roomId}:${copy}`;
}

/** The Durable Object name of a player's apartment. */
export function homeObjectName(ownerId: string): string {
  return `apartment:home:${ownerId}`;
}

/** Parses JSON text; null for missing or malformed (callers then validate). */
function parseJson(text: string | null): unknown {
  try {
    return JSON.parse(text ?? "null");
  } catch {
    return null;
  }
}

/** One room copy. A thin socket host around RoomCore. */
export class RoomInstance extends DurableObject<Env> {
  /** The room rules; created on the first socket (see coreFor). */
  private core: RoomCore | null = null;
  /** The Directory report in flight, so reports never overlap. */
  private reporting: Promise<void> | null = null;
  /** Set when state changed during a report, so another follows it. */
  private reportDirty = false;
  /** Last `core.venueRevision()` confirmed written to the Directory, or null until confirmed. */
  private reportedVenueRevision: number | null = null;
  /** `core.venueRevision()` captured by the currently in-flight Directory report, if any. */
  private inFlightVenueRevision: number | null = null;
  /** When the last directory report failed; null while the last one landed. */
  private reportFailedAt: number | null = null;
  /** Which room copy this object hosts; set with `core`. */
  private room: RoomCopy | null = null;
  /** The apartment owner, when this copy reports private apartment membership. */
  private home: string | null = null;
  /** Restored visitors finish their ban check on the first client frame. */
  private restoredApartmentIds: string[] = [];
  private restoredApartmentCheck: Promise<void> | null = null;
  /** Active courier contracts watched in this city room copy. */
  private readonly couriers = new CourierTracker();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered without waking the object, so idle sockets stay hibernated.
    ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS pending_courier_milestones (
        claim_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        milestone TEXT NOT NULL,
        observed_at INTEGER NOT NULL,
        PRIMARY KEY (claim_id, milestone)
      )`,
    );
    // After hibernation memory is empty but sockets stay open: rebuild from them.
    // Sockets with an unreadable attachment are closed rather than trusted.
    void ctx.blockConcurrencyWhile(async () => {
      const pending = this.loadStoredCourierMilestones();
      if (pending.length > 0) this.couriers.restorePending(pending);
      const ids: string[] = [];
      for (const ws of ctx.getWebSockets()) {
        const attachment = parseAttachment(ws.deserializeAttachment());
        if (!attachment) {
          ws.close(CLOSE_CODES.invalid, "invalid");
          continue;
        }
        const { identity, look, entity } = attachment;
        if (
          this.coreFor(attachment).restore(
            { ...identity, look },
            (message) => ws.send(message),
            (reason) => this.close(ws, reason),
            entity,
          )
        )
          ids.push(identity.id);
      }
      await this.applyBlocks(ids);
      await this.hydrateCouriers(ids);
      if (pending.length > 0) await this.flushCouriers(pending);
      if (this.home && ids.length > 0) {
        this.restoredApartmentIds = ids;
        void this.reportOccupancy();
      } else if (
        shouldFlushRestoredRoom({
          isListed: this.home === null,
          restoredCount: ids.length,
        })
      )
        void this.reportOccupancy();
    });
  }

  /**
   * WebSocket upgrade, forwarded by the gateway. Anything without the
   * gateway's identity header (or for a non-socket route) is refused.
   */
  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const route = matchRoute("GET", url.pathname);
    const identity = parseIdentity(
      parseJson(request.headers.get(IDENTITY_HEADER)),
    );
    if ((route?.kind !== "ws" && route?.kind !== "home") || !identity)
      return new Response("Bad request", { status: 400 });
    const look = parseLookParam(url.searchParams.get("look"));
    // an apartment is one copy per owner (copy 1, with the owner named)
    const attachment: Attachment =
      route.kind === "home"
        ? { identity, look, roomId: "apartment", copy: 1, owner: route.ownerId }
        : { identity, look, roomId: route.roomId, copy: route.copy };
    const core = this.coreFor(attachment);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [identity.id]);
    server.serializeAttachment(attachment);

    // A reconnect replaces the player's stale socket instead of being refused.
    for (const stale of this.ctx.getWebSockets(identity.id))
      if (stale !== server) stale.close(CLOSE_CODES.replaced, "replaced");
    core.leave(identity.id);
    await this.applyBlocks([identity.id]);
    await this.hydrateCouriers([identity.id]);
    const result = core.join(
      { ...identity, look: attachment.look },
      (message) => server.send(message),
      (reason) => this.close(server, reason),
    );
    if (!result.ok) server.close(CLOSE_CODES[result.reason], result.reason);
    if (result.ok && this.home)
      await this.confirmApartmentAdmission([identity.id]);
    else await this.reportOccupancy();
    return new Response(null, { status: 101, webSocket: client });
  }

  /**
   * One client message: hands it to RoomCore, persists a changed look or pose
   * in the socket attachment (for restore after hibernation), feeds city
   * positions to the courier tracker, and reports to the Directory when the
   * headcount or venues changed.
   */
  override async webSocketMessage(
    ws: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    const attachment = parseAttachment(ws.deserializeAttachment());
    const core = this.core;
    if (!attachment || !core) return;
    const id = attachment.identity.id;
    if (this.restoredApartmentIds.length > 0) {
      // Defer this check to a client frame so a ban RPC that wakes the room
      // can count and close restored sockets itself.
      this.restoredApartmentCheck ??= this.confirmApartmentAdmission(
        this.restoredApartmentIds,
      ).finally(() => {
        this.restoredApartmentIds = [];
        this.restoredApartmentCheck = null;
      });
      await this.restoredApartmentCheck;
      if (ws.readyState !== WebSocket.OPEN) return;
    }
    const before = core.occupancy();
    const venues = core.venueRevision();
    // Binary frames are not part of the protocol; "" counts as invalid.
    core.handle(id, typeof message === "string" ? message : "");
    const look = core.look(id);
    const entity = core.entity(id);
    const lookChanged =
      look !== null && JSON.stringify(look) !== JSON.stringify(attachment.look);
    const entityChanged =
      entity !== null && !sameEntity(entity, attachment.entity);
    if (lookChanged || entityChanged) {
      const nextBase: Attachment = {
        ...attachment,
        look: look ?? attachment.look,
      };
      // Attachments are capped, so the pose is the first thing dropped.
      if (entity) {
        const withEntity: Attachment = { ...nextBase, entity };
        if (
          encoder.encode(JSON.stringify(withEntity)).length <=
          MAX_ATTACHMENT_BYTES
        ) {
          ws.serializeAttachment(withEntity);
        } else {
          // Keep the socket valid even if a large look leaves no room for entity.
          const { entity: _dropped, ...withoutEntity } = nextBase;
          ws.serializeAttachment(withoutEntity);
        }
      } else {
        ws.serializeAttachment(nextBase);
      }
    }
    if (this.room?.roomId === "city" && entity) {
      const pending = this.couriers.observe(id, entity.x, entity.z, Date.now());
      if (pending.length > 0) {
        this.persistCourierMilestones(pending);
        await this.flushCouriers(pending);
      }
    }
    // a venue change reports too, so friends and counts follow a walk-in
    // without a reconnect; checking reportedVenueRevision also flushes a
    // revision bump from restore() after hibernation (#1426)
    if (
      shouldReportRoom({
        isListed: this.home === null,
        occupancyChanged: core.occupancy() !== before,
        venueBefore: venues,
        venueAfter: core.venueRevision(),
        reportedVenueRevision: this.reportedVenueRevision,
        inFlightVenueRevision: this.inFlightVenueRevision,
        reportFailedAt: this.reportFailedAt,
        now: Date.now(),
      })
    )
      await this.reportOccupancy();
  }

  /** A closed socket leaves the room. */
  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.drop(ws);
  }

  /** A failed socket leaves the room like a closed one. */
  override async webSocketError(ws: WebSocket): Promise<void> {
    await this.drop(ws);
  }

  /** RPC from the gateway when a player blocks someone in this copy. */
  block(byId: string, targetId: string): void {
    this.core?.block(byId, targetId);
  }

  /** RPC from the gateway for reports. */
  recentChat(): ChatLine[] {
    return this.core?.recentChat(REPORT_CHAT_LINES) ?? [];
  }

  /** RPC from the Directory after an admin ban; true when the player was here. */
  async enforceBan(targetId: string): Promise<boolean> {
    const kicked = this.core?.enforceBan(targetId) ?? false;
    // Also any socket RoomCore does not know, such as one mid-join.
    for (const ws of this.ctx.getWebSockets(targetId))
      ws.close(CLOSE_CODES.banned, "banned");
    if (kicked) await this.reportOccupancy();
    return kicked;
  }

  /** RPC from the Worker: the player's last accepted position and action here. */
  async positionOf(
    id: string,
  ): Promise<{ x: number; z: number; action: string } | null> {
    const entity = this.core?.entity(id);
    return entity ? { x: entity.x, z: entity.z, action: entity.action } : null;
  }

  /** RPC from the Worker: watch an active courier contract for this city player. */
  trackCourier(userId: string, watch: ActiveCourierWatch): void {
    if (this.room?.roomId !== "city" || watch.userId !== userId) return;
    this.couriers.track(watch);
  }

  /** Retries durably stored courier milestones independently of player activity. */
  override async alarm(): Promise<void> {
    const pending = this.loadStoredCourierMilestones();
    if (pending.length === 0) return;
    this.couriers.restorePending(pending);
    await this.flushCouriers(pending);
  }

  /** RPC from the Worker: check current position for any unobserved milestone,
   * flush pending writes, and return server-observed timestamps for settlement. */
  async observeCourier(
    userId: string,
    claimId: string,
    now: number,
  ): Promise<ObservedCourierMilestones | null> {
    if (this.room?.roomId !== "city") return null;
    if (!this.couriers.has(userId, claimId))
      await this.hydrateCouriers([userId]);
    const entity = this.core?.entity(userId);
    if (entity) this.couriers.observe(userId, entity.x, entity.z, now);
    const pending = this.couriers.pendingAll(userId, claimId);
    const observed = this.couriers.observedFor(userId, claimId);
    if (pending.length > 0) {
      this.persistCourierMilestones(pending);
      await this.flushCouriers(pending);
    }
    return observed;
  }

  /** The RoomCore for this object, created from the first socket's room. */
  private coreFor(room: Attachment): RoomCore {
    this.room ??= { roomId: room.roomId, copy: room.copy };
    this.home ??= room.owner ?? null;
    this.core ??= new RoomCore({
      roomId: room.roomId,
      now: Date.now,
      ...(room.owner ? { owner: room.owner } : {}),
    });
    return this.core;
  }

  /** Closes a socket with the WebSocket code mapped to a RoomCore reason. */
  private close(ws: WebSocket, reason: CloseReason): void {
    ws.close(CLOSE_CODES[reason], reason);
  }

  /** A socket ended: leave the room, flush courier writes, report headcount. */
  private async drop(ws: WebSocket): Promise<void> {
    const attachment = parseAttachment(ws.deserializeAttachment());
    if (!attachment || !this.core) return;
    const id = attachment.identity.id;
    // The stale socket of a reconnect closes after its replacement joined.
    const replaced = this.ctx
      .getWebSockets(id)
      .some((other) => other !== ws && other.readyState === WebSocket.OPEN);
    if (!replaced) this.core.leave(id);
    if (this.room?.roomId === "city") {
      const pending = this.couriers.pendingAll(id);
      if (pending.length > 0) await this.flushCouriers(pending);
      if (!replaced) this.couriers.forget(id);
    }
    await this.reportOccupancy();
  }

  /**
   * Loads these players' active courier contracts from D1 into the tracker.
   * Best effort: a D1 error is logged and observeCourier retries before settling.
   */
  private async hydrateCouriers(ids: string[]): Promise<void> {
    if (this.room?.roomId !== "city" || ids.length === 0) return;
    try {
      const watches = await loadActiveCourierContracts(
        this.env.DB,
        ids,
        Date.now(),
      );
      for (const watch of watches) this.couriers.track(watch);
    } catch (error) {
      // Non-fatal: observeCourier retries hydration before settling.
      console.error("courier hydration failed", error);
    }
  }

  /** Reads (and validates) milestones stored in SQLite, pickup before drop. */
  private loadStoredCourierMilestones(): PendingCourierMilestone[] {
    const rows = this.ctx.storage.sql
      .exec(
        `SELECT claim_id, user_id, milestone, observed_at
           FROM pending_courier_milestones
          ORDER BY CASE milestone WHEN 'pickup' THEN 0 ELSE 1 END, observed_at ASC`,
      )
      .toArray();
    const out: PendingCourierMilestone[] = [];
    for (const row of rows) {
      if (
        typeof row.claim_id === "string" &&
        typeof row.user_id === "string" &&
        isCourierMilestone(row.milestone) &&
        typeof row.observed_at === "number" &&
        Number.isSafeInteger(row.observed_at) &&
        row.observed_at > 0
      )
        out.push({
          id: row.claim_id,
          userId: row.user_id,
          milestone: row.milestone,
          observedAt: row.observed_at,
        });
    }
    return out;
  }

  /** Durably stores milestones before the D1 write; the first timestamp wins. */
  private persistCourierMilestones(
    items: readonly PendingCourierMilestone[],
  ): void {
    const sql = this.ctx.storage.sql;
    for (const item of items)
      sql.exec(
        `INSERT OR IGNORE INTO pending_courier_milestones
           (claim_id, user_id, milestone, observed_at)
         VALUES (?, ?, ?, ?)`,
        item.id,
        item.userId,
        item.milestone,
        item.observedAt,
      );
  }

  /** Arms the retry alarm unless one is already set. */
  private async scheduleCourierRetry(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) === null)
      await this.ctx.storage.setAlarm(Date.now() + COURIER_RETRY_ALARM_MS);
  }

  /**
   * Writes milestones to D1 (pickup first), deleting each stored row once it
   * lands. A failure for one contract skips its later milestones and arms the
   * retry alarm; the stored rows keep their original timestamps.
   */
  private async flushCouriers(
    items: readonly PendingCourierMilestone[],
  ): Promise<void> {
    const ordered = [...items].sort((a, b) =>
      a.milestone === b.milestone ? 0 : a.milestone === "pickup" ? -1 : 1,
    );
    const failedContracts = new Set<string>();
    for (const item of ordered) {
      if (failedContracts.has(item.id)) continue;
      try {
        await recordCourierMilestone(
          this.env.DB,
          item.userId,
          item.id,
          item.milestone,
          item.observedAt,
        );
        this.ctx.storage.sql.exec(
          `DELETE FROM pending_courier_milestones
            WHERE claim_id = ? AND milestone = ?`,
          item.id,
          item.milestone,
        );
        // Both persisted (true) and already-recorded/closed (false) stop retrying.
        this.couriers.markPersisted(item.userId, item.id, item.milestone);
      } catch (error) {
        // Keep the original server-observed timestamp durable for alarm retry.
        failedContracts.add(item.id);
        console.error("courier milestone write failed", error);
      }
    }
    const [remaining] = this.ctx.storage.sql
      .exec("SELECT COUNT(*) AS count FROM pending_courier_milestones")
      .toArray();
    if (failedContracts.size > 0 || Number(remaining?.count ?? 0) > 0)
      await this.scheduleCourierRetry();
  }

  /** Re-applies stored blocks involving these players to this copy (blocks are in D1). */
  private async applyBlocks(ids: string[]): Promise<void> {
    const core = this.core;
    if (!core || ids.length === 0) return;
    const { results } = await this.env.DB.prepare(
      `SELECT blocker_id, blocked_id FROM blocks
       WHERE blocker_id IN (SELECT value FROM json_each(?1))
          OR blocked_id IN (SELECT value FROM json_each(?1))`,
    )
      .bind(JSON.stringify(ids))
      .all();
    for (const { blocker_id, blocked_id } of results)
      if (typeof blocker_id === "string" && typeof blocked_id === "string")
        core.block(blocker_id, blocked_id);
  }

  /**
   * Registers apartment sockets before admitting them, then checks the bans
   * written before registration. A later ban can find the sockets through the
   * Directory. Waking a home also registers sockets from before this index.
   */
  private async confirmApartmentAdmission(ids: string[]): Promise<void> {
    const core = this.core;
    if (!core) return;
    try {
      await this.reportOccupancy();
      if (this.reportFailedAt !== null)
        throw new Error("Apartment membership unavailable");
      const { results } = await this.env.DB.prepare(
        `SELECT DISTINCT player_id FROM bans
          WHERE player_id IN (SELECT value FROM json_each(?))`,
      )
        .bind(JSON.stringify(ids))
        .all();
      for (const { player_id } of results)
        if (typeof player_id === "string") core.enforceBan(player_id);
    } catch (error) {
      // A socket whose ban status or membership couldn't be confirmed cannot
      // be admitted. Closing it also prunes its membership through drop().
      console.error("apartment admission failed", error);
      for (const id of ids) {
        core.leave(id);
        for (const ws of this.ctx.getWebSockets(id))
          ws.close(1011, "Apartment admission unavailable");
      }
    }
  }

  /**
   * Reports who is here and in which venue. One report is in flight at a
   * time and changes made during it fold into one fresh follow-up, so reports
   * land in order (an older one never overwrites a newer) and a player
   * crossing a venue boundary back and forth costs at most two writes.
   */
  private reportOccupancy(): Promise<void> {
    this.reportDirty = true;
    this.reporting ??= this.drainReports().finally(() => {
      this.reporting = null;
    });
    return this.reporting;
  }

  /**
   * Sends reports until nothing is dirty. A failed report stops the loop and
   * records the time; shouldReportRoom schedules the retry.
   */
  private async drainReports(): Promise<void> {
    while (this.reportDirty) {
      this.reportDirty = false;
      if (!this.core || !this.room) return;
      const venueRevision = this.core.venueRevision();
      this.inFlightVenueRevision = venueRevision;
      try {
        const directory = this.env.DIRECTORY.getByName(DIRECTORY_NAME);
        if (this.home)
          await directory.reportApartment(this.home, this.core.ids());
        else
          await directory.report(
            this.room.roomId,
            this.room.copy,
            this.core.occupancy(),
            this.core.ids(),
            this.core.venues(),
          );
        this.reportedVenueRevision = venueRevision;
        this.reportFailedAt = null;
      } catch (error) {
        // The room keeps working; the next message retries (see
        // shouldReportRoom) so friends and visit claims don't stay stale.
        console.error("directory report failed", error);
        this.reportFailedAt = Date.now();
        return;
      } finally {
        this.inFlightVenueRevision = null;
      }
    }
  }
}
