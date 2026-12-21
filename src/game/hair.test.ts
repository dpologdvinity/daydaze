// Hair looks: every style has a fit, old looks wear their style's own hair,
// codes round-trip, junk is rejected, and choices a style can't take fall back
// to its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CURLS,
  DENSITIES,
  FRINGES,
  FRIZZ,
  HAIR_TIES,
  LENGTHS,
  PARTS,
  TECHNIQUES,
  decodeHair,
  encodeHair,
  fitHair,
  hairFit,
  hairOf,
  nativeHair,
  tieColor,
  type HairLook,
} from "./hair.ts";
import { DEFAULT_LOOK, HAIR_STYLES, validateLook } from "./look.ts";

test("every hair style has a fit whose own hair it allows", () => {
  for (const { id } of HAIR_STYLES) {
    const fit = hairFit(id);
    const own = nativeHair(id, "#123456");
    assert.ok(fit.curls.includes(own.curl), `${id} curl`);
    assert.ok(fit.lengths.includes(own.length), `${id} length`);
    assert.ok(fit.parts.includes(own.part), `${id} part`);
    assert.ok(fit.fringes.includes(own.fringe), `${id} fringe`);
  }
});

test("loose cuts take the whole curl scale; braids and wraps keep their own", () => {
  assert.equal(hairFit("long-straight").curls.length, CURLS.length);
  assert.equal(nativeHair("long-curly", "#000000").curl, "3a");
  assert.deepEqual(hairFit("box-braids").curls, ["4c"]);
  assert.deepEqual(hairFit("hijab").techniques, ["solid"]);
  assert.deepEqual(hairFit("buzz").lengths, ["short"]);
  // a waist-length cut can be cut to mid-back, not to a crop
  assert.ok(hairFit("rapunzel").lengths.includes("mid-back"));
  assert.ok(!hairFit("rapunzel").lengths.includes("short"));
});

test("a look without a hair code wears its style's own hair", () => {
  const hair = hairOf({ hairStyle: "long-curly", hairColor: "#4a2a1c" });
  assert.deepEqual(hair, nativeHair("long-curly", "#4a2a1c"));
  assert.equal(hair.color.technique, "solid");
});

test("hair codes round-trip with and without a color technique", () => {
  const plain: HairLook = {
    ...nativeHair("mid-wavy", "#1b1014"),
    curl: "3c",
    density: "thick",
    frizz: "light",
    fringe: "curtain",
  };
  const ombre: HairLook = {
    ...plain,
    color: { base: "#1b1014", technique: "ombre", accent: "#ff4fb3" },
  };
  for (const hair of [plain, ombre]) {
    const code = encodeHair(hair);
    assert.deepEqual(
      hairOf({ hairStyle: "mid-wavy", hairColor: "#1b1014", hair: code }),
      hair,
    );
  }
  assert.ok(!encodeHair(plain).includes("|"));
  assert.ok(encodeHair(ombre).endsWith("|#ff4fb3"));
});

test("malformed hair codes are rejected", () => {
  const good = encodeHair(nativeHair("waves", "#000000"));
  for (const bad of [
    undefined,
    7,
    "",
    good.slice(1),
    `${good}0`,
    `${good}|#ff0000`, // a solid color carries no accent
    good.replace(/\d$/, "4"), // a technique with no accent
    `${good.slice(0, -1)}4|red`,
    `${good.slice(0, -1)}4|#ff0000|`,
    `x${good.slice(1)}`,
    `${CURLS.length}${good.slice(1)}`,
  ])
    assert.equal(decodeHair(bad), null, String(bad));
  assert.ok(decodeHair(good));
});

test("choices a style can't take fall back to the style's own", () => {
  const wild: HairLook = {
    ...nativeHair("long-straight", "#000000"),
    curl: "2b",
    length: "chin",
    part: "left",
    fringe: "curtain",
    color: { base: "#000000", technique: "balayage", accent: "#b77a3e" },
  };
  // switching to box braids keeps the color work but not the cut
  const braids = fitHair({ ...wild, style: "box-braids" });
  assert.equal(braids.curl, "4c");
  assert.equal(braids.length, "mid-back");
  assert.equal(braids.fringe, "none");
  assert.equal(braids.color.technique, "balayage");
  // a hijab keeps one solid cloth color
  assert.equal(fitHair({ ...wild, style: "hijab" }).color.technique, "solid");
  // a free cut keeps everything it allows
  const bob = fitHair({ ...wild, style: "sleek-bob" });
  assert.equal(bob.curl, "2b");
  assert.equal(bob.length, "chin");
  assert.equal(bob.fringe, "curtain");
});

test("looks carry an optional hair code through validateLook", () => {
  const hair = encodeHair({
    ...nativeHair(DEFAULT_LOOK.hairStyle, DEFAULT_LOOK.hairColor),
    curl: "4a",
  });
  assert.ok(validateLook({ ...DEFAULT_LOOK, hair }));
  assert.ok(validateLook(DEFAULT_LOOK));
  assert.ok(!validateLook({ ...DEFAULT_LOOK, hair: "zz" }));
  assert.ok(!validateLook({ ...DEFAULT_LOOK, hair: 12 }));
});

test("catalog ids are unique", () => {
  const lists: readonly (readonly { id: string }[])[] = [
    CURLS,
    DENSITIES,
    FRIZZ,
    LENGTHS,
    PARTS,
    FRINGES,
    TECHNIQUES,
  ];
  for (const list of lists) {
    const ids = list.map(({ id }) => id);
    assert.equal(new Set(ids).size, list.length);
    // one digit per part in the code
    assert.ok(list.length <= 10, ids.join());
  }
});

test("every code encodeHair writes decodes, already fitted to its style", () => {
  for (const { id } of HAIR_STYLES)
    for (const technique of TECHNIQUES.map((t) => t.id)) {
      const hair: HairLook = {
        ...nativeHair(id, "#102030"),
        curl: "4b",
        length: "waist",
        fringe: "curly",
        // a bad accent from a buggy caller falls back to one color
        color: { base: "#102030", technique, accent: "not a color" },
      };
      const code = encodeHair(hair);
      assert.ok(decodeHair(code), `${id} ${technique}`);
      const look = { hairStyle: id, hairColor: "#102030", hair: code };
      assert.equal(encodeHair(hairOf(look)), code);
    }
});

test("a code a style can't wear is refitted to the style", () => {
  const code = encodeHair({
    ...nativeHair("long-straight", "#000000"),
    curl: "4c",
    fringe: "curtain",
    color: { base: "#000000", technique: "ombre", accent: "#ff0000" },
  });
  assert.deepEqual(
    hairOf({ hairStyle: "hijab", hairColor: "#000000", hair: code }),
    nativeHair("hijab", "#000000"),
  );
  assert.equal(decodeHair(`${code}${"0".repeat(20)}`), null);
});

test("a style's bow or hair tie has its own color, its default until picked", () => {
  assert.equal(HAIR_TIES["bow-braids"], "Bow color");
  assert.equal(HAIR_TIES.waves, undefined);
  const look = { ...DEFAULT_LOOK, hairStyle: "bow-braids" as const };
  assert.match(tieColor(look), /^#[0-9a-f]{6}$/);
  assert.notEqual(tieColor(look), look.hairColor);
  assert.equal(tieColor({ ...look, tieColor: "#3a6bff" }), "#3a6bff");
});

test("looks carry an optional tie color through validateLook", () => {
  assert.ok(validateLook({ ...DEFAULT_LOOK, tieColor: "#3a6bff" }));
  assert.ok(!validateLook({ ...DEFAULT_LOOK, tieColor: "blue" }));
  assert.ok(!validateLook({ ...DEFAULT_LOOK, tieColor: undefined }));
});
