// Peer sync for consigned pots displayed in Gallery 44 over the room's `game`
// relay. Codec and validation live in src/game/economy/consignSync.ts. Each
// player sends their own consigned pots (from the save in `localStorage`) to
// the others in the gallery; received pots go to `galleryPots`, which the
// Gallery 44 room draws on its extra plinths. Messages are parsed and bounded
// by `parseGalleryPot` and `applyGalleryPotMessage`; muted senders are ignored.
import {
  applyGalleryPotMessage,
  encodeConsignedList,
  encodeGalleryPot,
  MAX_PEER_POT_SENDERS,
  parseGalleryPot,
} from "../../game/economy/consignSync.ts";
import { CONSIGN_SLOTS, type Consignment } from "../../game/economy/consign.ts";
import type { RoomId } from "../../game/rooms.ts";
import { loadSave, SAVE_KEY } from "../../game/save.ts";
import { createStore } from "../rooms/shared/store.ts";
import { peerCard } from "./peerCard.ts";
import { bothInVenue, localVenue } from "./peerVenue.ts";
import { onlineSession } from "./session.ts";

/** Floor spots along Gallery 44's west wall clear of the fold sculpture,
 * existing plinths, easel and walls (bounds x: -9..9, z: -7..6). */
export const PEER_PLINTH_SPOTS: readonly (readonly [number, number])[] = [
  [-7.8, -3.6],
  [-7.8, -0.6],
  [-7.8, 1.4],
];

/** Reactive store holding validated consigned pots keyed by peer player id. */
export const galleryPots = createStore<{
  peers: Map<string, (Consignment | null)[]>;
}>({
  peers: new Map(),
});

/** The session events this file listens to (a narrow slice, for tests). */
type GalleryPotEvents = {
  game: { from: string; data: string };
  profile: { id: string };
  snapshot: { roomId: RoomId };
  leave: string;
};

/** The part of `OnlineSession` used here; tests pass a stub. */
type GalleryPotSession = {
  room(): { roomId: RoomId } | null;
  remotePlayers: ReadonlyMap<string, unknown>;
  sendGame(to: string, data: string): boolean;
  on<K extends keyof GalleryPotEvents>(
    event: K,
    listener: (payload: GalleryPotEvents[K]) => void,
  ): () => void;
};

/** Test seams: default to the live session, the saved pots and the mute list. */
type GalleryPotDeps = {
  session?: GalleryPotSession | null;
  getPieces?: () => readonly Consignment[];
  getMutes?: () => readonly string[];
  subscribeMutes?: (listener: () => void) => () => void;
};

/** Your consigned pots from the saved game (validated by `loadSave`), or none
 * if storage is unavailable. */
function readLocalConsigned(): readonly Consignment[] {
  try {
    return loadSave(localStorage.getItem(SAVE_KEY), "").consigned.pieces;
  } catch {
    return [];
  }
}

/** Sends `pieces` to one player. With `includeClears` every slot is sent
 * (empty ones tell the peer to clear it); otherwise only filled slots. */
function sendPiecesTo(
  session: GalleryPotSession,
  to: string,
  pieces: readonly Consignment[],
  includeClears: boolean,
): void {
  const messages = includeClears
    ? encodeConsignedList(pieces)
    : pieces.slice(0, CONSIGN_SLOTS).flatMap((piece, s) => {
        const encoded = encodeGalleryPot({ k: "gp", s, piece });
        return encoded ? [encoded] : [];
      });
  for (const data of messages) {
    session.sendGame(to, data);
  }
}

/** Sends to everyone physically inside Gallery 44, at most
 * `MAX_PEER_POT_SENDERS` players, and only while you are inside Gallery 44. */
function sendToGalleryPeers(
  session: GalleryPotSession,
  pieces: readonly Consignment[],
  includeClears: boolean,
): void {
  if (localVenue(session) !== "gallery") return;
  let sent = 0;
  for (const peerId of session.remotePlayers.keys()) {
    if (sent >= MAX_PEER_POT_SENDERS) break;
    if (!bothInVenue(session, peerId, "gallery")) continue;
    sendPiecesTo(session, peerId, pieces, includeClears);
    sent += 1;
  }
}

/** Sends updated local consigned pots (including slot clears) to peers in Gallery 44. */
export function broadcastGalleryPots(
  pieces: readonly Consignment[],
  session: GalleryPotSession | null = onlineSession(),
): void {
  if (!session) return;
  sendToGalleryPeers(session, pieces, true);
}

/** Subscribes to Gallery 44 consigned-pot peer updates while mounted. */
export function listenForGalleryPots(deps: GalleryPotDeps = {}): () => void {
  const session: GalleryPotSession | null =
    deps.session === undefined ? onlineSession() : deps.session;
  if (!session) return () => {};
  const getPieces = deps.getPieces ?? readLocalConsigned;
  const getMutes = deps.getMutes ?? (() => peerCard.get().mutes);
  const subscribeMutes =
    deps.subscribeMutes ?? ((listener) => peerCard.subscribe(listener));

  const dropMutedPeers = () => {
    const mutes = getMutes();
    if (mutes.length === 0) return;
    const current = galleryPots.get().peers;
    let next: Map<string, (Consignment | null)[]> | null = null;
    for (const id of mutes) {
      if (current.has(id)) {
        next ??= new Map(current);
        next.delete(id);
      }
    }
    if (next) galleryPots.set({ peers: next });
  };

  const offs = [
    subscribeMutes(dropMutedPeers),
    session.on("game", ({ from, data }) => {
      if (getMutes().includes(from)) return;
      if (!bothInVenue(session, from, "gallery")) return;
      const msg = parseGalleryPot(data);
      if (!msg) return;
      const next = applyGalleryPotMessage(galleryPots.get().peers, from, msg);
      galleryPots.set({ peers: next });
    }),
    session.on("profile", ({ id }) => {
      if (!bothInVenue(session, id, "gallery")) return;
      sendPiecesTo(session, id, getPieces(), false);
    }),
    session.on("snapshot", () => {
      galleryPots.set({ peers: new Map() });
      if (localVenue(session) === "gallery") {
        sendToGalleryPeers(session, getPieces(), false);
      }
    }),
    session.on("leave", (id) => {
      const current = galleryPots.get().peers;
      if (!current.has(id)) return;
      const next = new Map(current);
      next.delete(id);
      galleryPots.set({ peers: next });
    }),
  ];

  // Share our consigned pots right away if we are already inside Gallery 44.
  sendToGalleryPeers(session, getPieces(), false);

  return () => {
    for (const off of offs) off();
    galleryPots.set({ peers: new Map() });
  };
}
