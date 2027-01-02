// The Directory Durable Object: a SQLite headcount per room copy plus a
// presence table, so the lobby lists copies and friends can see who is where.
// Apartment membership is stored separately for admin-ban enforcement.
// Room hosts (roomInstance.ts) push reports here; the Worker (index.ts) reads
// listings and presence. Counting and picking rules are in ../directoryCore.ts.
// Reports come from room objects, not browsers, but are still validated.

import { DurableObject } from "cloudflare:workers";
import { isRoomId, type RoomId } from "../../../src/game/rooms.ts";
import { isNetworkId } from "../../../src/net/networkProtocol.ts";
import {
  aggregateHotspots,
  listCopies,
  withVenueCounts,
  type CopyListing,
  type HotspotsListing,
} from "../directoryCore.ts";
import { ROOM_CAPACITY } from "../roomCore.ts";
import { parseCopy } from "../routes.ts";
import { homeObjectName, roomObjectName } from "./roomInstance.ts";

/** One per world: the headcount of every copy of every room, and who is
 * where, for friends' presence. */
export class Directory extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // copies: the last reported headcount of each room copy.
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS copies (
        room_id TEXT NOT NULL,
        copy INTEGER NOT NULL,
        count INTEGER NOT NULL,
        PRIMARY KEY (room_id, copy)
      )`,
    );
    // presence: where each player is now (one row per player); `venue` is the
    // walk-in venue inside the room copy, or the room id itself.
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS presence (
        player_id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        copy INTEGER NOT NULL,
        venue TEXT
      )`,
    );
    ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS apartment_presence (
        owner_id TEXT NOT NULL,
        player_id TEXT NOT NULL,
        PRIMARY KEY (owner_id, player_id)
      )`,
    );
    ctx.storage.sql.exec(
      "CREATE INDEX IF NOT EXISTS apartment_presence_player ON apartment_presence (player_id)",
    );
    // presence rows from before venues existed lack the column (#668)
    const columns = ctx.storage.sql
      .exec("PRAGMA table_info(presence)")
      .toArray()
      .flatMap((c) => (typeof c.name === "string" ? [c.name] : []));
    if (!columns.includes("venue"))
      ctx.storage.sql.exec("ALTER TABLE presence ADD COLUMN venue TEXT");
    // the room listing counts venues per room copy
    ctx.storage.sql.exec(
      "CREATE INDEX IF NOT EXISTS presence_room_copy ON presence (room_id, copy, venue)",
    );
  }

  /**
   * A room copy's headcount and who it is; they replace its last report.
   * Invalid room ids, copies, counts and player ids are ignored.
   */
  report(
    roomId: string,
    copy: number,
    count: number,
    ids: string[] = [],
    venues: Record<string, string> = {},
  ): void {
    if (!isRoomId(roomId) || !parseCopy(copy)) return;
    if (!Number.isInteger(count) || count < 0) return;
    const sql = this.ctx.storage.sql;
    sql.exec(
      `INSERT INTO copies (room_id, copy, count) VALUES (?, ?, ?)
       ON CONFLICT (room_id, copy) DO UPDATE SET count = excluded.count`,
      roomId,
      copy,
      count,
    );
    sql.exec(
      "DELETE FROM presence WHERE room_id = ? AND copy = ?",
      roomId,
      copy,
    );
    // a player in two places (mid-move) shows in the copy that spoke last
    for (const id of ids.slice(0, ROOM_CAPACITY))
      if (isNetworkId(id))
        sql.exec(
          `INSERT INTO presence (player_id, room_id, copy, venue)
           VALUES (?, ?, ?, ?)
           ON CONFLICT (player_id) DO UPDATE
             SET room_id = excluded.room_id, copy = excluded.copy,
                 venue = excluded.venue`,
          id,
          roomId,
          copy,
          // the room's own id unless the server derived a walk-in venue
          isRoomId(venues[id]) ? venues[id] : roomId,
        );
  }

  /** Replaces one apartment's membership without publishing it in the lobby. */
  reportApartment(ownerId: string, ids: string[]): void {
    if (!isNetworkId(ownerId)) return;
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM apartment_presence WHERE owner_id = ?", ownerId);
    for (const id of new Set(ids.slice(0, ROOM_CAPACITY))) {
      if (isNetworkId(id))
        sql.exec(
          "INSERT INTO apartment_presence (owner_id, player_id) VALUES (?, ?)",
          ownerId,
          id,
        );
    }
  }

  /** Where each of these players is, if they're in a room. */
  where(
    ids: string[],
  ): { id: string; roomId: RoomId; copy: number; venue: RoomId }[] {
    if (ids.length === 0) return [];
    return this.ctx.storage.sql
      .exec(
        `SELECT player_id, room_id, copy, venue FROM presence
         WHERE player_id IN (SELECT value FROM json_each(?))`,
        JSON.stringify(ids),
      )
      .toArray()
      .flatMap(({ player_id, room_id, copy, venue }) =>
        typeof player_id === "string" &&
        isRoomId(room_id) &&
        typeof copy === "number"
          ? [
              {
                id: player_id,
                roomId: room_id,
                copy,
                venue: isRoomId(venue) ? venue : room_id,
              },
            ]
          : [],
      );
  }

  /** Drops a banned player from public copies and apartments, counting the kicks. */
  async kickEverywhere(targetId: string): Promise<number> {
    const sql = this.ctx.storage.sql;
    const copies = sql
      .exec("SELECT room_id, copy FROM copies WHERE count > 0")
      .toArray()
      .flatMap(({ room_id, copy }) =>
        typeof room_id === "string" && typeof copy === "number"
          ? [roomObjectName(room_id, copy)]
          : [],
      );
    const apartments = sql
      .exec(
        "SELECT owner_id FROM apartment_presence WHERE player_id = ?",
        targetId,
      )
      .toArray()
      .flatMap(({ owner_id }) =>
        typeof owner_id === "string" ? [homeObjectName(owner_id)] : [],
      );
    const results = await Promise.allSettled(
      [...copies, ...apartments].map(async (name) =>
        this.env.ROOMS.getByName(name).enforceBan(targetId),
      ),
    );
    // Finish the other kicks even if one host fails. Let the gateway report
    // incomplete enforcement as an error so the admin can retry the ban.
    if (results.some((result) => result.status === "rejected"))
      throw new Error("One or more rooms could not enforce the ban");
    return results.filter(
      (result) => result.status === "fulfilled" && result.value,
    ).length;
  }

  /** Bounded aggregate counts for active public rooms and walk-in venues. */
  hotspots(adultOk = false): HotspotsListing {
    const copyRows = this.ctx.storage.sql
      .exec("SELECT room_id, copy, count FROM copies WHERE count > 0")
      .toArray()
      .flatMap(({ room_id, copy, count }) =>
        typeof room_id === "string" &&
        typeof copy === "number" &&
        typeof count === "number"
          ? [{ roomId: room_id, copy, count }]
          : [],
      );
    const venueRows = this.ctx.storage.sql
      .exec(
        `SELECT room_id, copy, venue, COUNT(*) AS n FROM presence
         WHERE venue IS NOT NULL AND venue != room_id
         GROUP BY room_id, copy, venue`,
      )
      .toArray()
      .flatMap(({ room_id, copy, venue, n }) =>
        typeof room_id === "string" &&
        typeof copy === "number" &&
        typeof venue === "string" &&
        typeof n === "number"
          ? [{ roomId: room_id, copy, venue, count: n }]
          : [],
      );
    return aggregateHotspots({
      copyRows,
      venueRows,
      capacity: ROOM_CAPACITY,
      adultOk,
      now: Date.now(),
    });
  }

  /** The copies of a room with headcounts, the pick, and walk-in venue counts. */
  list(roomId: RoomId): CopyListing {
    const rows = this.ctx.storage.sql
      .exec("SELECT copy, count FROM copies WHERE room_id = ?", roomId)
      .toArray();
    const listing = listCopies(
      rows.flatMap(({ copy, count }) =>
        typeof copy === "number" && typeof count === "number"
          ? [{ copy, count }]
          : [],
      ),
      ROOM_CAPACITY,
    );
    // who is inside a walk-in venue of this room, per copy
    const venues = this.ctx.storage.sql
      .exec(
        `SELECT copy, venue, COUNT(*) AS n FROM presence
         WHERE room_id = ? AND venue IS NOT NULL AND venue != room_id
         GROUP BY copy, venue`,
        roomId,
      )
      .toArray();
    return withVenueCounts(
      listing,
      venues.flatMap(({ copy, venue, n }) =>
        typeof copy === "number" && isRoomId(venue) && typeof n === "number"
          ? [{ copy, venue, count: n }]
          : [],
      ),
    );
  }
}
