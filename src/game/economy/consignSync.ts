// Compact codec and bounded peer state for showing consigned pots to other
// players in Gallery 44 over the room's `game` relay (MAX_GAME_DATA = 200).
// Every incoming payload is strictly validated and its score recalculated.
//
// Wire format (JSON, short keys to fit MAX_GAME_DATA): `k` "gp" is the message
// kind, `s` the slot (0 to CONSIGN_SLOTS - 1). A clear has only those two. A
// piece also has `t` target (b/v/m), `g` glaze index into GLAZES, `h` height
// in whole cm, `l` and `r` the left and right profile radii in whole cm (one
// per clay band), `p` price and `a` listedAt (epoch ms). Lengths travel in
// centimeters so the payload stays small and integer-only.
import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";
import { cleanPot, GLAZES, type PotTarget } from "../minigames/pottery.ts";
import { CONSIGN_SLOTS, type Consignment } from "./consign.ts";

/** Hard cap on tracked peers holding Gallery 44 consignments in memory. */
export const MAX_PEER_POT_SENDERS = 32;
/** Upper bound on a relayed consignment asking price (coins). */
export const MAX_POT_PRICE = 10_000;
/** Latest epoch ms a JS Date represents, matching networkProtocol.ts. */
export const MAX_LISTED_AT = 8.64e15;

/** Accepted ranges (cm) for a pot's profile radius and height. */
const MIN_RADIUS_CM = 15;
const MAX_RADIUS_CM = 95;
const MIN_HEIGHT_CM = 40;
const MAX_HEIGHT_CM = 150;
/** Radii per side: the clay profile's height bands. */
const CLAY_BANDS = 8;

/** Wire code for each pot target. */
const TARGET_CODES: Record<PotTarget, "b" | "v" | "m"> = {
  bowl: "b",
  vase: "v",
  mug: "m",
};

/** The inverse of TARGET_CODES; a Map so any unknown value is simply absent. */
const CODE_TARGETS = new Map<unknown, PotTarget>([
  ["b", "bowl"],
  ["v", "vase"],
  ["m", "mug"],
]);

/** The exact key sets of a clear message and of a piece message; extras are rejected. */
const CLEAR_KEYS = new Set(["k", "s"]);
const PIECE_KEYS = new Set(["k", "s", "t", "g", "h", "l", "r", "p", "a"]);

/** A relayed slot update (`piece` present) or slot clear (`piece` omitted). */
export type GalleryPotMessage =
  { k: "gp"; s: number; piece: Consignment } | { k: "gp"; s: number };

/** A peer pot chosen for display on one of Gallery 44's plinths. */
export type PeerDisplayPot = {
  /** The sending player's id. */
  peerId: string;
  /** Which of the sender's slots (0 to CONSIGN_SLOTS - 1). */
  slot: number;
  piece: Consignment;
};

/** An integer from `min` to `max`, inclusive. */
function isIntInRange(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}

/** A plain object (not an array, class instance or exotic prototype). */
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Exactly one in-range integer radius per clay band. */
function isRadiusList(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === CLAY_BANDS &&
    value.every((entry) => isIntInRange(entry, MIN_RADIUS_CM, MAX_RADIUS_CM))
  );
}

/** Meters to whole centimeters. */
function toCm(value: number): number {
  return Math.round(value * 100);
}

/** Encodes one consigned-pot update or clear message, or null when invalid. */
export function encodeGalleryPot(message: GalleryPotMessage): string | null {
  if (!isIntInRange(message.s, 0, CONSIGN_SLOTS - 1)) return null;
  if (!("piece" in message)) {
    return JSON.stringify({ k: "gp", s: message.s });
  }
  const { piece } = message;
  if (
    !isIntInRange(piece.price, 0, MAX_POT_PRICE) ||
    !isIntInRange(piece.listedAt, 0, MAX_LISTED_AT)
  ) {
    return null;
  }
  const glazeIndex = GLAZES.findIndex((g) => g.color === piece.pot.glaze);
  if (glazeIndex < 0) return null;
  const h = toCm(piece.pot.clay.height);
  const l = piece.pot.clay.left.map(toCm);
  const r = piece.pot.clay.right.map(toCm);
  if (
    !isIntInRange(h, MIN_HEIGHT_CM, MAX_HEIGHT_CM) ||
    !isRadiusList(l) ||
    !isRadiusList(r)
  ) {
    return null;
  }
  // Verify rounded geometry is still valid and uncollapsed before sending.
  const roundedPot = cleanPot({
    clay: {
      left: l.map((v) => v / 100),
      right: r.map((v) => v / 100),
      height: h / 100,
    },
    target: piece.pot.target,
    glaze: piece.pot.glaze,
  });
  if (!roundedPot) return null;
  const encoded = JSON.stringify({
    k: "gp",
    s: message.s,
    t: TARGET_CODES[piece.pot.target],
    g: glazeIndex,
    h,
    l,
    r,
    p: piece.price,
    a: piece.listedAt,
  });
  return encoded.length <= MAX_GAME_DATA ? encoded : null;
}

/** Strictly parses one relayed consigned-pot message, or null if invalid. */
export function parseGalleryPot(data: string): GalleryPotMessage | null {
  if (typeof data !== "string" || data.length > MAX_GAME_DATA) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isPlainRecord(parsed)) return null;
  const keys = Object.keys(parsed);
  if (parsed.k !== "gp" || !isIntInRange(parsed.s, 0, CONSIGN_SLOTS - 1)) {
    return null;
  }
  if (keys.length === CLEAR_KEYS.size && keys.every((k) => CLEAR_KEYS.has(k))) {
    return { k: "gp", s: parsed.s };
  }
  if (
    keys.length !== PIECE_KEYS.size ||
    !keys.every((k) => PIECE_KEYS.has(k))
  ) {
    return null;
  }
  const target = CODE_TARGETS.get(parsed.t);
  const glazeIndex = parsed.g;
  const h = parsed.h;
  const l = parsed.l;
  const r = parsed.r;
  const price = parsed.p;
  const listedAt = parsed.a;
  if (
    !target ||
    !isIntInRange(glazeIndex, 0, GLAZES.length - 1) ||
    !isIntInRange(h, MIN_HEIGHT_CM, MAX_HEIGHT_CM) ||
    !isRadiusList(l) ||
    !isRadiusList(r) ||
    !isIntInRange(price, 0, MAX_POT_PRICE) ||
    !isIntInRange(listedAt, 0, MAX_LISTED_AT)
  ) {
    return null;
  }
  const glaze = GLAZES[glazeIndex]?.color;
  if (!glaze) return null;
  const pot = cleanPot({
    clay: {
      left: l.map((v) => v / 100),
      right: r.map((v) => v / 100),
      height: h / 100,
    },
    target,
    glaze,
  });
  if (!pot) return null;
  return {
    k: "gp",
    s: parsed.s,
    piece: { pot, listedAt, price },
  };
}

/** Encodes all CONSIGN_SLOTS for a player: present pieces and clear notices for empty slots. */
export function encodeConsignedList(pieces: readonly Consignment[]): string[] {
  const messages: string[] = [];
  for (let s = 0; s < CONSIGN_SLOTS; s++) {
    const piece = pieces[s];
    const encoded = piece
      ? encodeGalleryPot({ k: "gp", s, piece })
      : encodeGalleryPot({ k: "gp", s });
    if (encoded) messages.push(encoded);
  }
  return messages;
}

/** Applies one validated message immutably, bounding tracked senders. */
export function applyGalleryPotMessage(
  peers: ReadonlyMap<string, (Consignment | null)[]>,
  peerId: string,
  message: GalleryPotMessage,
): Map<string, (Consignment | null)[]> {
  const existing = peers.get(peerId);
  if (!("piece" in message)) {
    if (!existing) return new Map(peers);
    const nextSlots = [...existing];
    nextSlots[message.s] = null;
    const next = new Map(peers);
    if (nextSlots.every((slot) => slot === null)) next.delete(peerId);
    else next.set(peerId, nextSlots);
    return next;
  }
  if (!existing && peers.size >= MAX_PEER_POT_SENDERS) {
    return new Map(peers);
  }
  const nextSlots: (Consignment | null)[] = existing
    ? [...existing]
    : Array<Consignment | null>(CONSIGN_SLOTS).fill(null);
  nextSlots[message.s] = message.piece;
  const next = new Map(peers);
  next.set(peerId, nextSlots);
  return next;
}

/** Picks up to `maxSlots` peer pieces in deterministic peerId/slot order. */
export function selectDisplayPots(
  peers: ReadonlyMap<string, readonly (Consignment | null)[]>,
  maxSlots = CONSIGN_SLOTS,
): PeerDisplayPot[] {
  const out: PeerDisplayPot[] = [];
  const peerIds = [...peers.keys()].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  for (const peerId of peerIds) {
    const slots = peers.get(peerId);
    if (!slots) continue;
    for (let slot = 0; slot < Math.min(slots.length, CONSIGN_SLOTS); slot++) {
      const piece = slots[slot];
      if (!piece) continue;
      out.push({ peerId, slot, piece });
      if (out.length >= maxSlots) return out;
    }
  }
  return out;
}
