// Persistent 13+ club membership in D1. All writes are conditional SQL in
// one transaction, so a stale client, duplicate action or competing approval
// cannot exceed membership limits or impersonate a club owner.
import {
  CLUB_DIRECTORY_SIZE,
  CLUB_IDLE_MS,
  CLUB_MAX_MEMBERS,
  CLUB_MAX_MEMBERSHIPS,
  CLUB_MAX_REQUESTS,
  CLUB_REQUEST_MS,
  parseClubReports,
  parseClubs,
  type ClubAction,
  type ClubReport,
  type Clubs,
} from "../../src/net/clubs.ts";
import { filterChat, isAllowedUsername } from "./chatFilter.ts";
import type { Db, Statement } from "./progressStore.ts";

/** Server-selected tier. The 18+ account gate is a future prerequisite. */
const TIER = 13;

/** These helpers receive only internal SQL aliases or parameter positions. */
function unblocked(a: string, b: string): string {
  return `NOT EXISTS (SELECT 1 FROM blocks b
    WHERE (b.blocker_id = ${a} AND b.blocked_id = ${b})
       OR (b.blocker_id = ${b} AND b.blocked_id = ${a}))`;
}

function eligible(club: string, person: string): string {
  return `NOT EXISTS (SELECT 1 FROM club_members peer
    WHERE peer.club_id = ${club} AND peer.status = 'active'
      AND NOT (${unblocked("peer.user_id", person)}))`;
}

const activeCount = (club: string) =>
  `(SELECT COUNT(*) FROM club_members m WHERE m.club_id = ${club} AND m.status = 'active')`;

const liveMemberships = (person: string, cutoff: string) =>
  `(SELECT COUNT(*) FROM club_members m WHERE m.user_id = ${person}
      AND (m.status = 'active' OR m.at >= ${cutoff}))`;

const livePublic = (person: string, idleCutoff: string) => `c.listed = 1
  AND c.updated_at >= ${idleCutoff}
  AND ${eligible("c.id", person)}
  AND NOT EXISTS (SELECT 1 FROM bans WHERE player_id = c.owner_id)`;

const owner = (actor: string, clubId: string) =>
  `EXISTS (SELECT 1 FROM clubs c WHERE c.id = ${clubId}
      AND c.owner_id = ${actor} AND c.tier = ${TIER})`;

/** Directory and member rows are read in one consistent snapshot. Public
 * viewers never see member identities; accepted members see only peers they
 * haven't blocked, and only owners see unexpired pending applicants.
 */
export async function clubDirectory(
  db: Db,
  actor: string,
  now: number,
): Promise<Clubs> {
  const pendingCutoff = now - CLUB_REQUEST_MS;
  const idleCutoff = now - CLUB_IDLE_MS;
  const [summary, roster] = await db.batch([
    db
      .prepare(
        `SELECT c.id, c.name, c.interest, c.badge, c.color, c.listed,
        c.updated_at >= ?2 AS active, ${activeCount("c.id")} AS count,
        CASE WHEN c.owner_id = ?1 THEN 'owner'
             WHEN mine.status = 'active' THEN 'member'
             WHEN mine.status = 'pending' THEN 'pending' ELSE 'none' END AS membership
      FROM clubs c
      LEFT JOIN club_members mine ON mine.club_id = c.id AND mine.user_id = ?1
        AND (mine.status = 'active' OR mine.at >= ?3)
      WHERE c.tier = ${TIER} AND (mine.user_id IS NOT NULL OR (${livePublic("?1", "?2")}))
      ORDER BY mine.user_id IS NULL, c.updated_at DESC, c.id
      LIMIT ${CLUB_DIRECTORY_SIZE}`,
      )
      .bind(actor, idleCutoff, pendingCutoff),
    db
      .prepare(
        `SELECT c.id AS clubId, u.id, u.username AS name, m.status,
        CASE WHEN c.owner_id = m.user_id THEN 'owner' ELSE 'member' END AS role
      FROM clubs c
      JOIN club_members mine ON mine.club_id = c.id AND mine.user_id = ?1 AND mine.status = 'active'
      JOIN club_members m ON m.club_id = c.id
      JOIN users u ON u.id = m.user_id
      WHERE c.tier = ${TIER} AND ${unblocked("m.user_id", "?1")}
        AND NOT EXISTS (SELECT 1 FROM bans WHERE player_id = m.user_id)
        AND (m.status = 'active' OR (c.owner_id = ?1 AND m.at >= ?2))
      ORDER BY c.id, m.at, m.user_id`,
      )
      .bind(actor, pendingCutoff),
  ]);
  if (!summary || !roster) throw new Error("incomplete club directory");
  const clubs = summary.results.map((row) => {
    const people = roster.results.filter((person) => person.clubId === row.id);
    return {
      ...row,
      listed: row.listed === 1,
      active: row.active === 1,
      members: people
        .filter((p) => p.status === "active")
        .map(({ id, name, role }) => ({ id, name, role })),
      requests: people
        .filter((p) => p.status === "pending")
        .map(({ id, name }) => ({ id, name })),
    };
  });
  const result = parseClubs({ clubs });
  if (!result) throw new Error("invalid club directory");
  return result;
}

/** Any change must report a matched SQL row. A repeat or unauthorized write
 * does nothing, and the client can safely refresh the directory.
 */
async function changed(db: Db, statements: Statement[]): Promise<boolean> {
  const result = await db.batch(statements);
  return result.some((entry) => entry.meta.changes > 0);
}

/** Apply one validated action. Every permission/capacity check is part of the
 * write statement rather than a stale read in an earlier request. */
export async function applyClubAction(
  db: Db,
  actor: string,
  action: ClubAction,
  now: number,
  newId: string,
): Promise<boolean> {
  const pendingCutoff = now - CLUB_REQUEST_MS;
  const idleCutoff = now - CLUB_IDLE_MS;
  if (action.type === "create") {
    if (
      !isAllowedUsername(action.name) ||
      filterChat(action.name, { strict: true }) !== action.name
    )
      return false;
    return changed(db, [
      db
        .prepare(
          `INSERT OR IGNORE INTO clubs
      (id, owner_id, name, interest, badge, color, listed, tier, updated_at)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ${TIER}, ?8
      WHERE ${liveMemberships("?2", "?9")} < ${CLUB_MAX_MEMBERSHIPS}`,
        )
        .bind(
          newId,
          actor,
          action.name,
          action.interest,
          action.badge,
          action.color,
          Number(action.listed),
          now,
          pendingCutoff,
        ),
    ]);
  }
  const id = action.clubId;
  switch (action.type) {
    case "request": {
      // Remove expired pending requests from this club/account before checking
      // caps. The insert itself is conditional and leaves existing members intact.
      const result = await db.batch([
        db
          .prepare(
            `DELETE FROM club_members WHERE status = 'pending' AND at < ?3
          AND (club_id = ?2 OR user_id = ?1)
          AND EXISTS (SELECT 1 FROM clubs c WHERE c.id = club_members.club_id AND c.tier = ${TIER})`,
          )
          .bind(actor, id, pendingCutoff),
        db
          .prepare(
            `INSERT OR IGNORE INTO club_members (club_id,user_id,status,at)
          SELECT c.id,?1,'pending',?3 FROM clubs c
          WHERE c.id = ?2 AND c.tier = ${TIER} AND ${livePublic("?1", "?4")}
            AND ${activeCount("c.id")} < ${CLUB_MAX_MEMBERS}
            AND (SELECT COUNT(*) FROM club_members m WHERE m.club_id = c.id AND m.status = 'pending') < ${CLUB_MAX_REQUESTS}
            AND ${liveMemberships("?1", "?5")} < ${CLUB_MAX_MEMBERSHIPS}`,
          )
          .bind(actor, id, now, idleCutoff, pendingCutoff),
      ]);
      return (result[1]?.meta.changes ?? 0) > 0;
    }
    case "approve":
      return changed(db, [
        db
          .prepare(
            `UPDATE club_members SET status = 'active', at = ?4
        WHERE club_id = ?2 AND user_id = ?3 AND status = 'pending' AND at >= ?5
          AND ${owner("?1", "?2")} AND ${activeCount("?2")} < ${CLUB_MAX_MEMBERS}
          AND ${eligible("?2", "?3")} AND NOT EXISTS (SELECT 1 FROM bans WHERE player_id = ?3)`,
          )
          .bind(actor, id, action.targetId, now, pendingCutoff),
      ]);
    case "decline":
    case "remove":
      return changed(db, [
        db
          .prepare(
            `DELETE FROM club_members WHERE club_id = ?2 AND user_id = ?3
        AND user_id <> ?1 AND status = ?4 AND ${owner("?1", "?2")}`,
          )
          .bind(
            actor,
            id,
            action.targetId,
            action.type === "decline" ? "pending" : "active",
          ),
      ]);
    case "transfer":
      return changed(db, [
        db
          .prepare(
            `UPDATE clubs AS c SET owner_id = ?3, updated_at = ?4
        WHERE id = ?2 AND owner_id = ?1 AND tier = ${TIER} AND ?3 <> ?1
          AND EXISTS (SELECT 1 FROM club_members WHERE club_id = c.id AND user_id = ?3 AND status = 'active')
          AND ${eligible("c.id", "?3")}
          AND NOT EXISTS (SELECT 1 FROM bans WHERE player_id = ?3)
          AND NOT EXISTS (SELECT 1 FROM clubs other WHERE other.id <> c.id AND other.owner_id = ?3 AND lower(other.name) = lower(c.name))`,
          )
          .bind(actor, id, action.targetId, now),
      ]);
    case "visibility":
      return changed(db, [
        db
          .prepare(
            `UPDATE clubs SET listed = ?3, updated_at = ?4
        WHERE id = ?2 AND owner_id = ?1 AND tier = ${TIER}`,
          )
          .bind(actor, id, Number(action.listed), now),
      ]);
    case "leave":
      // An owner must transfer first while other active members remain.
      // With no others, leaving deletes the club and its pending requests.
      return changed(db, [
        db
          .prepare(
            `DELETE FROM club_members WHERE club_id = ?2 AND user_id = ?1
          AND EXISTS (SELECT 1 FROM clubs WHERE id = ?2 AND owner_id <> ?1 AND tier = ${TIER})`,
          )
          .bind(actor, id),
        db
          .prepare(
            `DELETE FROM clubs WHERE id = ?2 AND owner_id = ?1 AND tier = ${TIER}
          AND NOT EXISTS (SELECT 1 FROM club_members WHERE club_id = ?2 AND user_id <> ?1 AND status = 'active')`,
          )
          .bind(actor, id),
      ]);
    case "report":
      return changed(db, [
        db
          .prepare(
            `INSERT OR IGNORE INTO club_reports
        (club_id,name,owner_id,reporter_id,at)
        SELECT c.id,c.name,c.owner_id,?1,?3 FROM clubs c
        WHERE c.id = ?2 AND c.tier = ${TIER} AND c.owner_id <> ?1 AND (
          (${livePublic("?1", "?4")}) OR EXISTS (
            SELECT 1 FROM club_members WHERE club_id = c.id AND user_id = ?1 AND (status = 'active' OR at >= ?5)))`,
          )
          .bind(actor, id, now, idleCutoff, pendingCutoff),
      ]);
  }
}

/** The newest reports, with only the evidence from the club listing. The
 * Worker must authorize the administrator before calling this query.
 */
export async function clubReports(db: Db): Promise<ClubReport[]> {
  const { results } = await db
    .prepare(
      `SELECT id, club_id AS clubId, name, owner_id AS ownerId,
    reporter_id AS reporterId, at FROM club_reports ORDER BY id DESC LIMIT ${CLUB_DIRECTORY_SIZE}`,
    )
    .all();
  const parsed = parseClubReports({ reports: results });
  if (!parsed) throw new Error("invalid club report");
  return parsed;
}
