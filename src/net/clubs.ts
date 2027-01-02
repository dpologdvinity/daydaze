// Shared types and validation for persistent account clubs and the opt-in
// directory. The server owns membership, roles, access and moderation.
import { isOneOf, isRecord } from "../game/core/typed.ts";
import { isValidDisplayName } from "../game/save.ts";

export const CLUB_INTERESTS = [
  "motors",
  "dance",
  "fashion",
  "music",
  "photography",
  "gardening",
  "sports",
  "detective",
  "cooking",
  "gaming",
  "collecting",
  "roleplay",
] as const;
export const CLUB_BADGES = [
  "star",
  "moon",
  "leaf",
  "heart",
  "diamond",
] as const;
export const CLUB_MAX_MEMBERS = 16;
export const CLUB_MAX_REQUESTS = 16;
export const CLUB_MAX_MEMBERSHIPS = 5;
export const CLUB_DIRECTORY_SIZE = 50;
/** A public listing disappears after thirty days without owner activity. */
export const CLUB_IDLE_MS = 30 * 86_400_000;
/** Pending requests stop occupying slots after seven days. */
export const CLUB_REQUEST_MS = 7 * 86_400_000;

type ClubInterest = (typeof CLUB_INTERESTS)[number];
type ClubBadge = (typeof CLUB_BADGES)[number];
type ClubDesign = {
  name: string;
  interest: ClubInterest;
  badge: ClubBadge;
  color: string;
  listed: boolean;
};
export type ClubAction =
  | ({ type: "create" } & ClubDesign)
  | { type: "request" | "leave" | "report"; clubId: string }
  | {
      type: "approve" | "decline" | "remove" | "transfer";
      clubId: string;
      targetId: string;
    }
  | { type: "visibility"; clubId: string; listed: boolean };

type ClubPerson = { id: string; name: string };
type ClubMember = ClubPerson & { role: "owner" | "member" };
export type ClubListing = ClubDesign & {
  id: string;
  active: boolean;
  count: number;
  membership: "none" | "pending" | "owner" | "member";
  /** Member identities are visible only to current members. */
  members: ClubMember[];
  /** Pending applicants are visible only to the owner. */
  requests: ClubPerson[];
};
export type Clubs = { clubs: ClubListing[] };
export type ClubReport = {
  id: number;
  clubId: string;
  name: string;
  ownerId: string;
  reporterId: string;
  at: number;
};

/** Club names are short original labels; moderation is an additional server check. */
function safeId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(value);
}

function clubName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[A-Za-z0-9 _-]{3,24}$/.test(value) &&
    value.trim() === value
  );
}

function design(value: unknown): ClubDesign | null {
  if (!isRecord(value)) return null;
  const { name, interest, badge, color, listed } = value;
  return clubName(name) &&
    isOneOf(CLUB_INTERESTS, interest) &&
    isOneOf(CLUB_BADGES, badge) &&
    typeof color === "string" &&
    /^#[0-9a-fA-F]{6}$/.test(color) &&
    typeof listed === "boolean"
    ? { name, interest, badge, color, listed }
    : null;
}

/** Only the server's fixed action shapes can reach a database write. */
export function parseClubAction(value: unknown): ClubAction | null {
  if (!isRecord(value)) return null;
  const { type, clubId, targetId, listed } = value;
  if (type === "create") {
    const parsed = design(value);
    return parsed && { type, ...parsed };
  }
  if (!safeId(clubId)) return null;
  if (isOneOf(["request", "leave", "report"] as const, type))
    return { type, clubId };
  if (isOneOf(["approve", "decline", "remove", "transfer"] as const, type))
    return safeId(targetId) ? { type, clubId, targetId } : null;
  if (type === "visibility" && typeof listed === "boolean")
    return { type, clubId, listed };
  return null;
}

function person(value: unknown): ClubPerson | null {
  return isRecord(value) && safeId(value.id) && isValidDisplayName(value.name)
    ? { id: value.id, name: value.name }
    : null;
}

function member(value: unknown): ClubMember | null {
  const found = person(value);
  if (
    !found ||
    !isRecord(value) ||
    !isOneOf(["owner", "member"] as const, value.role)
  )
    return null;
  return { ...found, role: value.role };
}

/** Reject malformed arrays entirely, avoiding a partially trusted roster. */
function list<T>(
  value: unknown,
  limit: number,
  parse: (value: unknown) => T | null,
): T[] | null {
  if (!Array.isArray(value) || value.length > limit) return null;
  const result: T[] = [];
  for (const raw of value) {
    const item = parse(raw);
    if (!item) return null;
    result.push(item);
  }
  return result;
}

function listing(value: unknown): ClubListing | null {
  const parsed = design(value);
  if (!parsed || !isRecord(value)) return null;
  const { id, active, count, membership } = value;
  const members = list(value.members, CLUB_MAX_MEMBERS, member);
  const requests = list(value.requests, CLUB_MAX_REQUESTS, person);
  if (
    !safeId(id) ||
    typeof active !== "boolean" ||
    typeof count !== "number" ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > CLUB_MAX_MEMBERS ||
    !isOneOf(["none", "pending", "owner", "member"] as const, membership) ||
    !members ||
    !requests
  )
    return null;
  if ((membership === "none" || membership === "pending") && members.length)
    return null;
  if (membership !== "owner" && requests.length) return null;
  if (membership === "none" && (!parsed.listed || !active)) return null;
  return { ...parsed, id, active, count, membership, members, requests };
}

/** The entire directory, including bounded personal memberships and rosters. */
export function parseClubs(value: unknown): Clubs | null {
  const parsed = isRecord(value)
    ? list(value.clubs, CLUB_DIRECTORY_SIZE, listing)
    : null;
  return parsed ? { clubs: parsed } : null;
}

function report(value: unknown): ClubReport | null {
  if (!isRecord(value)) return null;
  const { id, clubId, name, ownerId, reporterId, at } = value;
  return typeof id === "number" &&
    Number.isSafeInteger(id) &&
    id > 0 &&
    safeId(clubId) &&
    clubName(name) &&
    safeId(ownerId) &&
    safeId(reporterId) &&
    typeof at === "number" &&
    Number.isSafeInteger(at) &&
    at >= 0 &&
    at <= 8.64e15
    ? { id, clubId, name, ownerId, reporterId, at }
    : null;
}

/** Moderators receive a bounded list of immutable club name reports. */
export function parseClubReports(value: unknown): ClubReport[] | null {
  return isRecord(value)
    ? list(value.reports, CLUB_DIRECTORY_SIZE, report)
    : null;
}
