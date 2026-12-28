// The RoomInstance Durable Object: one hibernating WebSocket host per room
// copy or apartment. The rules live in `roomCore.ts`; this adapter only wires
// sockets, identity and the Directory to them.
import { DurableObject } from "cloudflare:workers";
import {
  CourierTracker,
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
export const DIRECTORY_NAME = "world";
// Cloudflare Durable Object WebSocket attachments are capped at 2,048 bytes.
const MAX_ATTACHMENT_BYTES = 2048;
const encoder = new TextEncoder();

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

function parseJson(text: string | null): unknown {
  try {
    return JSON.parse(text ?? "null");
  } catch {
    return null;
  }
}

/** One room copy. A thin socket host around RoomCore. */
export class RoomInstance extends DurableObject<Env> {
  private core: RoomCore | null = null;
  private reporting: Promise<void> | null = null;
  private reportDirty = false;
  /** Last `core.venueRevision()` confirmed written to the Directory, or null until confirmed. */
  private reportedVenueRevision: number | null = null;
  /** `core.venueRevision()` captured by the currently in-flight Directory report, if any. */
  private inFlightVenueRevision: number | null = null;
  /** When the last directory report failed; null while the last one landed. */
  private reportFailedAt: number | null = null;
  private room: RoomCopy | null = null;
  /** An apartment copy's owner; apartments aren't listed in the Directory. */
  private home: string | null = null;
  /** Active courier contracts watched in this city room copy. */
  private readonly couriers = new CourierTracker();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
    // After hibernation memory is empty but sockets stay open: rebuild from them.
    void ctx.blockConcurrencyWhile(async () => {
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
      if (
        shouldFlushRestoredRoom({
          isListed: this.home === null,
          restoredCount: ids.length,
        })
      )
        void this.reportOccupancy();
    });
  }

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
    await this.reportOccupancy();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(
    ws: WebSocket,
    message: string | ArrayBuffer,
  ): Promise<void> {
    const attachment = parseAttachment(ws.deserializeAttachment());
    const core = this.core;
    if (!attachment || !core) return;
    const id = attachment.identity.id;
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
      if (pending.length > 0) await this.flushCouriers(pending);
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

  override async webSocketClose(ws: WebSocket): Promise<void> {
    await this.drop(ws);
  }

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

  /** RPC from the Worker: the player's last accepted position here, or null. */
  async positionOf(id: string): Promise<{ x: number; z: number } | null> {
    const entity = this.core?.entity(id);
    return entity ? { x: entity.x, z: entity.z } : null;
  }

  /** RPC from the Worker: watch an active courier contract for this city player. */
  trackCourier(userId: string, watch: ActiveCourierWatch): void {
    if (this.room?.roomId !== "city" || watch.userId !== userId) return;
    this.couriers.track(watch);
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
    if (pending.length > 0) await this.flushCouriers(pending);
    return observed;
  }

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

  private close(ws: WebSocket, reason: CloseReason): void {
    ws.close(CLOSE_CODES[reason], reason);
  }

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

  private async flushCouriers(
    items: readonly PendingCourierMilestone[],
  ): Promise<void> {
    const failedContracts = new Set<string>();
    for (const item of items) {
      if (failedContracts.has(item.id)) continue;
      try {
        await recordCourierMilestone(
          this.env.DB,
          item.userId,
          item.id,
          item.milestone,
          item.observedAt,
        );
        // Both persisted (true) and already-recorded/closed (false) stop retrying.
        this.couriers.markPersisted(item.userId, item.id, item.milestone);
      } catch (error) {
        // Keep the original server-observed timestamp pending for retry.
        failedContracts.add(item.id);
        console.error("courier milestone write failed", error);
      }
    }
  }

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

  private async drainReports(): Promise<void> {
    while (this.reportDirty) {
      this.reportDirty = false;
      if (!this.core || !this.room || this.home) return;
      const venueRevision = this.core.venueRevision();
      this.inFlightVenueRevision = venueRevision;
      try {
        await this.env.DIRECTORY.getByName(DIRECTORY_NAME).report(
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
