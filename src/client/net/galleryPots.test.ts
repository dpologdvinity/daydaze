// Tests for Gallery 44 consigned-pot peer listener and broadcaster.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Consignment } from "../../game/economy/consign.ts";
import {
  encodeGalleryPot,
  MAX_PEER_POT_SENDERS,
} from "../../game/economy/consignSync.ts";
import { GLAZES, scorePot, TARGETS } from "../../game/minigames/pottery.ts";
import type { RoomId } from "../../game/rooms.ts";
import {
  broadcastGalleryPots,
  galleryPots,
  listenForGalleryPots,
} from "./galleryPots.ts";
import { peerCard } from "./peerCard.ts";

function makePiece(price = 55): Consignment {
  const clay = {
    left: [...TARGETS.vase.radii],
    right: [...TARGETS.vase.radii],
    height: TARGETS.vase.height,
  };
  return {
    pot: {
      clay,
      target: "vase",
      glaze: GLAZES[1].color,
      score: scorePot(clay, "vase").score,
    },
    listedAt: 1_735_000_000_000,
    price,
  };
}

function createFakeSession(initialRoom: RoomId = "gallery") {
  let currentRoom: RoomId = initialRoom;
  const remotePlayers = new Map<string, unknown>([["peer-1", {}]]);
  const sent: { to: string; data: string }[] = [];
  type FakeEvents = {
    game: { from: string; data: string };
    profile: { id: string };
    snapshot: { roomId: RoomId };
    leave: string;
  };
  const listeners: {
    [K in keyof FakeEvents]: Set<(payload: FakeEvents[K]) => void>;
  } = {
    game: new Set(),
    profile: new Set(),
    snapshot: new Set(),
    leave: new Set(),
  };

  function on<K extends keyof FakeEvents>(
    event: K,
    listener: (payload: FakeEvents[K]) => void,
  ): () => void {
    const set: Set<(payload: FakeEvents[K]) => void> = listeners[event];
    set.add(listener);
    return () => set.delete(listener);
  }

  return {
    sent,
    remotePlayers,
    setRoom(roomId: RoomId) {
      currentRoom = roomId;
    },
    emitGame(from: string, data: string) {
      for (const fn of listeners.game) fn({ from, data });
    },
    emitProfile(id: string) {
      for (const fn of listeners.profile) fn({ id });
    },
    emitSnapshot(roomId: RoomId) {
      currentRoom = roomId;
      for (const fn of listeners.snapshot) fn({ roomId });
    },
    emitLeave(id: string) {
      for (const fn of listeners.leave) fn(id);
    },
    session: {
      room: () => ({ roomId: currentRoom }),
      remotePlayers,
      sendGame(to: string, data: string) {
        sent.push({ to, data });
        return true;
      },
      on,
    },
  };
}

describe("galleryPots listener", () => {
  it("receives valid peer pots, drops invalid or muted ones, and cleans up on leave/unmount", () => {
    const fake = createFakeSession("gallery");
    const piece = makePiece(64);
    const encoded = encodeGalleryPot({ k: "gp", s: 0, piece });
    assert.ok(encoded !== null);

    let mutes: string[] = [];
    const stop = listenForGalleryPots({
      session: fake.session,
      getPieces: () => [piece],
      getMutes: () => mutes,
    });

    // Sends local piece immediately on mount in gallery.
    assert.equal(fake.sent.length, 1);
    assert.equal(fake.sent[0]?.to, "peer-1");

    // Accepts valid incoming pot.
    fake.emitGame("peer-1", encoded);
    assert.equal(galleryPots.get().peers.get("peer-1")?.[0]?.price, 64);

    // Ignores malformed payload.
    fake.emitGame("peer-1", "{bad");
    assert.equal(galleryPots.get().peers.get("peer-1")?.[0]?.price, 64);

    // Ignores muted peer.
    mutes = ["peer-2"];
    fake.emitGame("peer-2", encoded);
    assert.equal(galleryPots.get().peers.has("peer-2"), false);

    // Clears leaving peer; leaving an unknown peer is a no-op.
    fake.emitLeave("unknown");
    fake.emitLeave("peer-1");
    assert.equal(galleryPots.get().peers.has("peer-1"), false);

    // Profile arrival in gallery sends local pieces without empty clears.
    fake.sent.length = 0;
    fake.emitProfile("peer-3");
    assert.equal(fake.sent.length, 1);
    assert.equal(fake.sent[0]?.to, "peer-3");

    // Profile arrival outside gallery sends nothing.
    fake.sent.length = 0;
    fake.setRoom("city");
    fake.emitProfile("peer-4");
    assert.equal(fake.sent.length, 0);
    fake.setRoom("gallery");

    // Snapshot to non-gallery room clears state and does not send.
    fake.emitGame("peer-3", encoded);
    assert.equal(galleryPots.get().peers.size, 1);
    fake.sent.length = 0;
    fake.emitSnapshot("city");
    assert.equal(galleryPots.get().peers.size, 0);
    assert.equal(fake.sent.length, 0);

    // Cleanup resets store and unsubscribes.
    fake.emitSnapshot("gallery");
    fake.emitGame("peer-3", encoded);
    assert.equal(galleryPots.get().peers.size, 1);
    stop();
    assert.equal(galleryPots.get().peers.size, 0);
    fake.emitGame("peer-3", encoded);
    assert.equal(galleryPots.get().peers.size, 0);
  });

  it("broadcastGalleryPots sends full slot updates including clears in gallery only", () => {
    const fake = createFakeSession("gallery");
    broadcastGalleryPots([makePiece(40)], fake.session);
    assert.equal(fake.sent.length, 3);

    fake.sent.length = 0;
    fake.setRoom("city");
    broadcastGalleryPots([makePiece(40)], fake.session);
    assert.equal(fake.sent.length, 0);

    // Null session is a no-op.
    broadcastGalleryPots([makePiece(40)], null);
  });

  it("caps broadcasts at MAX_PEER_POT_SENDERS and skips unencodable pieces", () => {
    const fake = createFakeSession("gallery");
    fake.remotePlayers.clear();
    for (let i = 0; i < MAX_PEER_POT_SENDERS + 2; i++) {
      fake.remotePlayers.set(`peer-${i}`, {});
    }
    const invalidPiece: Consignment = {
      ...makePiece(40),
      price: -1,
    };
    const stop = listenForGalleryPots({
      session: fake.session,
      getPieces: () => [invalidPiece, makePiece(50)],
      getMutes: () => [],
    });
    assert.equal(fake.sent.length, MAX_PEER_POT_SENDERS);
    stop();
  });

  it("no-ops offline or with null session and handles default getters safely", () => {
    const noopOffline = listenForGalleryPots();
    noopOffline();
    const noopNull = listenForGalleryPots({ session: null });
    noopNull();

    const fake = createFakeSession("gallery");
    const piece = makePiece(64);
    const encoded = encodeGalleryPot({ k: "gp", s: 0, piece });
    assert.ok(encoded !== null);
    const stop = listenForGalleryPots({ session: fake.session });
    fake.emitGame("peer-1", encoded);
    assert.equal(galleryPots.get().peers.get("peer-1")?.[0]?.price, 64);
    stop();
  });

  it("drops already-displayed pots when a player is muted", () => {
    const fake = createFakeSession("gallery");
    const piece = makePiece(72);
    const encoded = encodeGalleryPot({ k: "gp", s: 0, piece });
    assert.ok(encoded !== null);

    peerCard.set({ mutes: [] });
    const stop = listenForGalleryPots({ session: fake.session });
    try {
      fake.emitGame("peer-1", encoded);
      fake.emitGame("peer-2", encoded);
      assert.equal(galleryPots.get().peers.has("peer-1"), true);
      assert.equal(galleryPots.get().peers.has("peer-2"), true);

      peerCard.set({ mutes: ["peer-1"] });
      assert.equal(galleryPots.get().peers.has("peer-1"), false);
      assert.equal(galleryPots.get().peers.has("peer-2"), true);
    } finally {
      stop();
      peerCard.set({ mutes: [] });
    }
  });

  it("syncs consigned pots in walk-in Gallery 44 while ignoring peers outside", async () => {
    const { setWalkInVenue } = await import("../city/here.ts");
    const { WALK_INS } = await import("../../game/city/buildings/walkIns.ts");
    const galleryWalkIn = WALK_INS.find((w) => w.venue === "gallery");
    assert.ok(galleryWalkIn);
    const [gx, gz] = galleryWalkIn.aperture.center;
    const [gnx, gnz] = galleryWalkIn.aperture.normal;
    const galleryInside = { x: gx - gnx * 2, z: gz - gnz * 2 };
    const galleryOutside = { x: gx + gnx * 2, z: gz + gnz * 2 };

    const fake = createFakeSession("city");
    const piece = makePiece(88);
    const encoded = encodeGalleryPot({ k: "gp", s: 0, piece });
    assert.ok(encoded !== null);
    fake.remotePlayers.set("peer-1", { next: galleryInside });
    fake.remotePlayers.set("peer-2", { next: galleryOutside });

    setWalkInVenue("gallery");
    const stop = listenForGalleryPots({
      session: fake.session,
      getPieces: () => [piece],
      getMutes: () => [],
    });
    try {
      // sends only to the peer inside Gallery 44
      assert.equal(fake.sent.length, 1);
      assert.equal(fake.sent[0]?.to, "peer-1");

      // accepts pot from peer inside Gallery 44, drops pot from sidewalk peer
      fake.emitGame("peer-1", encoded);
      fake.emitGame("peer-2", encoded);
      assert.equal(galleryPots.get().peers.get("peer-1")?.[0]?.price, 88);
      assert.equal(galleryPots.get().peers.has("peer-2"), false);

      // leaving Gallery 44 stops broadcasts
      fake.sent.length = 0;
      setWalkInVenue(null);
      broadcastGalleryPots([piece], fake.session);
      assert.equal(fake.sent.length, 0);
    } finally {
      setWalkInVenue(null);
      stop();
    }
  });
});
