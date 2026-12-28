// Tests for Gallery 44 consigned-pot peer sync codec and state reducers.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";
import {
  GLAZES,
  scorePot,
  TARGETS,
  type FiredPot,
} from "../minigames/pottery.ts";
import { CONSIGN_SLOTS, type Consignment } from "./consign.ts";
import {
  applyGalleryPotMessage,
  encodeConsignedList,
  encodeGalleryPot,
  MAX_LISTED_AT,
  MAX_PEER_POT_SENDERS,
  MAX_POT_PRICE,
  parseGalleryPot,
  selectDisplayPots,
} from "./consignSync.ts";

function makePiece(
  target: FiredPot["target"] = "vase",
  glazeIndex = 1,
  price = 64,
  listedAt = 1_700_000_000_000,
): Consignment {
  const spec = TARGETS[target];
  const clay = {
    left: [...spec.radii],
    right: [...spec.radii],
    height: spec.height,
  };
  const glaze = GLAZES[glazeIndex]?.color ?? GLAZES[0].color;
  return {
    pot: {
      clay,
      target,
      glaze,
      score: scorePot(clay, target).score,
    },
    listedAt,
    price,
  };
}

describe("consignSync codec", () => {
  it("round-trips bowl, vase and mug pieces within MAX_GAME_DATA", () => {
    for (const target of ["bowl", "vase", "mug"] as const) {
      for (let g = 0; g < GLAZES.length; g++) {
        const piece = makePiece(target, g, 42 + g, 1_735_000_000_000 + g);
        const encoded = encodeGalleryPot({
          k: "gp",
          s: g % CONSIGN_SLOTS,
          piece,
        });
        assert.ok(encoded !== null, `expected encode for ${target} glaze ${g}`);
        assert.ok(
          encoded.length <= MAX_GAME_DATA,
          `encoded length ${encoded.length} exceeds ${MAX_GAME_DATA}`,
        );
        const decoded = parseGalleryPot(encoded);
        assert.ok(decoded !== null && "piece" in decoded);
        assert.equal(decoded.k, "gp");
        assert.equal(decoded.s, g % CONSIGN_SLOTS);
        assert.equal(decoded.piece.pot.target, target);
        assert.equal(decoded.piece.pot.glaze, piece.pot.glaze);
        assert.equal(decoded.piece.price, piece.price);
        assert.equal(decoded.piece.listedAt, piece.listedAt);
        assert.deepEqual(decoded.piece.pot.clay, piece.pot.clay);
        assert.equal(decoded.piece.pot.score, piece.pot.score);
      }
    }
  });

  it("round-trips clear slot messages", () => {
    for (let s = 0; s < CONSIGN_SLOTS; s++) {
      const encoded = encodeGalleryPot({ k: "gp", s });
      assert.ok(encoded !== null);
      assert.ok(encoded.length <= MAX_GAME_DATA);
      assert.deepEqual(parseGalleryPot(encoded), { k: "gp", s });
    }
  });

  it("recalculates pot score from clay rather than trusting sender", () => {
    const piece = makePiece("vase", 0, 80, 1_700_000_000_000);
    const encoded = encodeGalleryPot({ k: "gp", s: 0, piece });
    assert.ok(encoded !== null);
    const decoded = parseGalleryPot(encoded);
    assert.ok(decoded !== null && "piece" in decoded);
    assert.equal(
      decoded.piece.pot.score,
      scorePot(decoded.piece.pot.clay, "vase").score,
    );
  });

  it("rejects invalid encode inputs", () => {
    const piece = makePiece("mug", 0, 12, 1_700_000_000_000);
    assert.equal(encodeGalleryPot({ k: "gp", s: -1 }), null);
    assert.equal(encodeGalleryPot({ k: "gp", s: CONSIGN_SLOTS }), null);
    assert.equal(encodeGalleryPot({ k: "gp", s: 1.5 }), null);
    assert.equal(
      encodeGalleryPot({
        k: "gp",
        s: 0,
        piece: { ...piece, price: -1 },
      }),
      null,
    );
    assert.equal(
      encodeGalleryPot({
        k: "gp",
        s: 0,
        piece: { ...piece, price: MAX_POT_PRICE + 1 },
      }),
      null,
    );
    assert.equal(
      encodeGalleryPot({
        k: "gp",
        s: 0,
        piece: { ...piece, listedAt: MAX_LISTED_AT + 1 },
      }),
      null,
    );
    assert.equal(
      encodeGalleryPot({
        k: "gp",
        s: 0,
        piece: { ...piece, pot: { ...piece.pot, glaze: "#000000" } },
      }),
      null,
    );
    assert.equal(
      encodeGalleryPot({
        k: "gp",
        s: 0,
        piece: {
          ...piece,
          pot: {
            ...piece.pot,
            clay: {
              left: Array<number>(8).fill(0.4),
              right: Array<number>(8).fill(0.4),
              height: 2.0,
            },
          },
        },
      }),
      null,
    );
    assert.equal(
      encodeGalleryPot({
        k: "gp",
        s: 0,
        piece: {
          ...piece,
          pot: {
            ...piece.pot,
            clay: {
              left: Array<number>(8).fill(0.95),
              right: Array<number>(8).fill(0.95),
              height: 1.5,
            },
          },
        },
      }),
      null,
    );
  });

  it("rejects malformed, oversized, extra-key and out-of-range payloads", () => {
    assert.equal(parseGalleryPot("not json"), null);
    assert.equal(parseGalleryPot("[]"), null);
    assert.equal(parseGalleryPot("null"), null);
    assert.equal(parseGalleryPot("123"), null);
    assert.equal(parseGalleryPot("x".repeat(MAX_GAME_DATA + 1)), null);
    assert.equal(parseGalleryPot(JSON.stringify({ k: "other", s: 0 })), null);
    assert.equal(parseGalleryPot(JSON.stringify({ k: "gp", s: -1 })), null);
    assert.equal(parseGalleryPot(JSON.stringify({ k: "gp", s: 3 })), null);
    assert.equal(parseGalleryPot(JSON.stringify({ k: "gp", s: 0.5 })), null);
    assert.equal(parseGalleryPot(JSON.stringify({ k: "gp", s: "0" })), null);
    assert.equal(
      parseGalleryPot(JSON.stringify({ k: "gp", s: 0, extra: 1 })),
      null,
    );

    const valid = {
      k: "gp",
      s: 0,
      t: "v",
      g: 1,
      h: 120,
      l: [30, 42, 49, 50, 43, 32, 25, 28],
      r: [30, 42, 49, 50, 43, 32, 25, 28],
      p: 64,
      a: 1_700_000_000_000,
    };
    assert.ok(parseGalleryPot(JSON.stringify(valid)) !== null);
    assert.equal(
      parseGalleryPot(JSON.stringify({ ...valid, extra: true })),
      null,
    );
    assert.equal(parseGalleryPot(JSON.stringify({ ...valid, t: "x" })), null);
    assert.equal(parseGalleryPot(JSON.stringify({ ...valid, g: -1 })), null);
    assert.equal(
      parseGalleryPot(JSON.stringify({ ...valid, g: GLAZES.length })),
      null,
    );
    assert.equal(parseGalleryPot(JSON.stringify({ ...valid, g: 1.5 })), null);
    assert.equal(parseGalleryPot(JSON.stringify({ ...valid, h: 39 })), null);
    assert.equal(parseGalleryPot(JSON.stringify({ ...valid, h: 151 })), null);
    assert.equal(parseGalleryPot(JSON.stringify({ ...valid, h: 100.5 })), null);
    assert.equal(
      parseGalleryPot(JSON.stringify({ ...valid, l: [30, 42] })),
      null,
    );
    assert.equal(
      parseGalleryPot(
        JSON.stringify({ ...valid, l: [14, 42, 49, 50, 43, 32, 25, 28] }),
      ),
      null,
    );
    assert.equal(
      parseGalleryPot(
        JSON.stringify({ ...valid, r: [96, 42, 49, 50, 43, 32, 25, 28] }),
      ),
      null,
    );
    assert.equal(
      parseGalleryPot(
        JSON.stringify({ ...valid, l: [30.5, 42, 49, 50, 43, 32, 25, 28] }),
      ),
      null,
    );
    assert.equal(parseGalleryPot(JSON.stringify({ ...valid, p: -1 })), null);
    assert.equal(
      parseGalleryPot(JSON.stringify({ ...valid, p: MAX_POT_PRICE + 1 })),
      null,
    );
    assert.equal(parseGalleryPot(JSON.stringify({ ...valid, a: -1 })), null);
    assert.equal(
      parseGalleryPot(JSON.stringify({ ...valid, a: MAX_LISTED_AT + 1 })),
      null,
    );
    // collapsed thin wall
    assert.equal(
      parseGalleryPot(
        JSON.stringify({
          ...valid,
          h: 150,
          l: Array<number>(8).fill(95),
          r: Array<number>(8).fill(95),
        }),
      ),
      null,
    );
  });

  it("encodes up to CONSIGN_SLOTS pieces plus clear messages for empty slots", () => {
    const one = encodeConsignedList([makePiece("bowl", 2, 30)]);
    assert.equal(one.length, CONSIGN_SLOTS);
    assert.ok("piece" in (parseGalleryPot(one[0] ?? "") ?? {}));
    assert.deepEqual(parseGalleryPot(one[1] ?? ""), { k: "gp", s: 1 });
    assert.deepEqual(parseGalleryPot(one[2] ?? ""), { k: "gp", s: 2 });
  });
});

describe("consignSync state", () => {
  it("sets, updates and clears peer slots immutably", () => {
    const p0 = makePiece("mug", 0, 15);
    const p1 = makePiece("vase", 1, 70);
    const initial = new Map<string, (Consignment | null)[]>();

    const next1 = applyGalleryPotMessage(initial, "peer-a", {
      k: "gp",
      s: 0,
      piece: p0,
    });
    assert.equal(initial.size, 0);
    assert.equal(next1.get("peer-a")?.[0]?.price, 15);

    const next2 = applyGalleryPotMessage(next1, "peer-a", {
      k: "gp",
      s: 0,
      piece: p1,
    });
    assert.equal(next1.get("peer-a")?.[0]?.price, 15);
    assert.equal(next2.get("peer-a")?.[0]?.price, 70);

    const clearedUnknown = applyGalleryPotMessage(initial, "missing", {
      k: "gp",
      s: 0,
    });
    assert.equal(clearedUnknown.size, 0);

    const twoSlots = applyGalleryPotMessage(next2, "peer-a", {
      k: "gp",
      s: 1,
      piece: p0,
    });
    const clearedOne = applyGalleryPotMessage(twoSlots, "peer-a", {
      k: "gp",
      s: 0,
    });
    assert.equal(clearedOne.get("peer-a")?.[0], null);
    assert.equal(clearedOne.get("peer-a")?.[1]?.price, 15);

    const cleared = applyGalleryPotMessage(next2, "peer-a", { k: "gp", s: 0 });
    assert.equal(cleared.has("peer-a"), false);
  });

  it("refuses new peers once MAX_PEER_POT_SENDERS is reached", () => {
    let peers = new Map<string, (Consignment | null)[]>();
    const piece = makePiece("bowl", 0, 20);
    for (let i = 0; i < MAX_PEER_POT_SENDERS; i++) {
      peers = applyGalleryPotMessage(peers, `p${String(i).padStart(2, "0")}`, {
        k: "gp",
        s: 0,
        piece,
      });
    }
    assert.equal(peers.size, MAX_PEER_POT_SENDERS);
    const over = applyGalleryPotMessage(peers, "overflow", {
      k: "gp",
      s: 0,
      piece,
    });
    assert.equal(over.size, MAX_PEER_POT_SENDERS);
    assert.equal(over.has("overflow"), false);
    // Updating an existing peer still works.
    const updated = applyGalleryPotMessage(peers, "p00", {
      k: "gp",
      s: 1,
      piece,
    });
    assert.equal(updated.get("p00")?.[1]?.price, 20);
  });

  it("selects up to CONSIGN_SLOTS display pots deterministically", () => {
    const pA = makePiece("mug", 0, 12);
    const pB = makePiece("bowl", 1, 24);
    const pC = makePiece("vase", 2, 48);
    const pD = makePiece("vase", 3, 60);
    const peers = new Map<string, (Consignment | null)[]>([
      ["peer-b", [pC, pD, null]],
      ["peer-a", [null, pA, pB]],
    ]);
    const shown = selectDisplayPots(peers);
    assert.equal(shown.length, CONSIGN_SLOTS);
    assert.deepEqual(
      shown.map((x) => [x.peerId, x.slot, x.piece.price]),
      [
        ["peer-a", 1, 12],
        ["peer-a", 2, 24],
        ["peer-b", 0, 48],
      ],
    );

    const single = selectDisplayPots(
      new Map<string, (Consignment | null)[]>([["peer-a", [pA, null, null]]]),
    );
    assert.equal(single.length, 1);
  });
});
