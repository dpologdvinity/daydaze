// Looks: the default and NPC looks use catalog ids, catalogs have unique ids, and
// validateLook accepts valid combinations and rejects junk.
import { test } from "node:test";
import assert from "node:assert/strict";
// the wire limits the room server enforces on a look's face and makeup codes
import { MAX_FACE_CODE, MAX_MAKEUP_CODE } from "../../net/networkProtocol.ts";
import {
  browTuneOf,
  decodeBrowTune,
  encodeBrowTune,
  NATURAL_LIMBS,
  decodeLimbs,
  encodeLimbs,
  limbsOf,
  BEARDS,
  SHORT_CUTS,
  modelSuffix,
  bodyOf,
  BROWS,
  PRONOUNS,
  FIGURES,
  DEFAULT_FACE,
  DEFAULT_MAKEUP,
  NO_PIERCINGS,
  decodePiercings,
  encodePiercings,
  piercingsOf,
  decodeMakeup,
  decodeSwim,
  encodeMakeup,
  encodeSwim,
  makeupOf,
  EYE_COLORS,
  decodeFace,
  encodeFace,
  FACE_SLIDERS,
  faceOf,
  seededFace,
  seededMakeup,
  DEFAULT_LOOK,
  EYESHADOWS,
  GLOSSES,
  isColor,
  isMeshLash,
  LASHES,
  HAIR_COLORS,
  hairBowColor,
  HAIR_STYLES,
  LIPS,
  GLASSES,
  FRAME_COLORS,
  LENSES,
  MOODS,
  NPC_LOOKS,
  OUTFIT_COLORS,
  OUTFITS,
  SKINS,
  SWIMSUITS,
  DEFAULT_SWIM,
  isMood,
  swimFor,
  swimAssets,
  validateLook,
  validateSwim,
} from "./look.ts";
import { IRIS_PATTERNS } from "./irisPatterns.ts";

test("custom colors survive look, face, makeup and swim validation", () => {
  const face = { ...DEFAULT_FACE, eyeColor: "#123abc" };
  assert.deepEqual(decodeFace(encodeFace(face)), face);
  const makeup = { ...DEFAULT_MAKEUP, blush: "#45abcd", highlight: "#123456" };
  assert.deepEqual(decodeMakeup(encodeMakeup(makeup)), makeup);
  assert.equal(
    validateLook({
      ...DEFAULT_LOOK,
      hairColor: "#123abc",
      outfitColor: "#012345",
      lips: "#000000",
      shadow: "#ffffff",
      face: encodeFace(face),
      makeup: encodeMakeup(makeup),
    }),
    true,
  );
  assert.equal(validateSwim({ ...DEFAULT_SWIM, color: "#a1b2c3" }), true);
});

test("individual nose, mouth and chin adjustments round-trip with custom eyes", () => {
  const face = {
    ...DEFAULT_FACE,
    noseLength: 0.7,
    noseBridge: -0.4,
    noseTip: 0.3,
    mouthWidth: -0.8,
    chinHeight: 0.2,
    chinDepth: -0.6,
    eyeColor: "#123abc",
  };
  const code = encodeFace(face);
  assert.deepEqual(decodeFace(code), face);
  assert.ok(code.length <= 32, "fits the multiplayer field limit");
  assert.equal(decodeFace(`${encodeFace(DEFAULT_FACE)}~`), null);
  assert.equal(decodeFace(`${encodeFace(DEFAULT_FACE)}~abcdef~abcdef`), null);
});

test("the original hair color is valid only for hair", () => {
  assert.equal(validateLook({ ...DEFAULT_LOOK, hairColor: "original" }), true);
  assert.equal(
    validateLook({ ...DEFAULT_LOOK, outfitColor: "original" }),
    false,
  );
});

test("custom colors reject malformed values and leave skin catalog controlled", () => {
  for (const color of [
    "red",
    "#abc",
    "#1234567",
    "url(bad)",
    "#12345z",
    "#123456\n",
  ]) {
    for (const field of ["hairColor", "outfitColor", "lips", "shadow"]) {
      assert.equal(validateLook({ ...DEFAULT_LOOK, [field]: color }), false);
    }
    assert.equal(validateSwim({ ...DEFAULT_SWIM, color }), false);
  }
  // any RGB skin is fine; a non-color, non-catalog skin is not
  assert.equal(validateLook({ ...DEFAULT_LOOK, skin: "#123abc" }), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, skin: "tan" }), false);
  assert.equal(decodeFace(`${encodeFace(DEFAULT_FACE)}|red`), null);
  assert.equal(decodeMakeup(`${encodeMakeup(DEFAULT_MAKEUP)}|red|`), null);
});

test("the default look and every NPC look use catalog ids", () => {
  assert.equal(validateLook(DEFAULT_LOOK), true);
  for (const npc of NPC_LOOKS) assert.equal(validateLook(npc.look), true);
});

test("new characters start with a natural face ready for optional makeup", () => {
  assert.equal(DEFAULT_LOOK.lips, "lips-bare-balm");
  assert.equal(DEFAULT_LOOK.hairStyle, "long-waves");
  assert.equal(makeupOf(DEFAULT_LOOK).shadowStyle, "none");
  assert.equal(makeupOf(DEFAULT_LOOK).liner, "none");
});

test("catalogs have unique ids and the outfits from the spec", () => {
  for (const catalog of [
    SKINS,
    HAIR_STYLES,
    HAIR_COLORS,
    LIPS,
    BROWS,
    OUTFITS,
    OUTFIT_COLORS,
    EYESHADOWS,
    MOODS,
  ]) {
    const ids = catalog.map((option) => option.id);
    assert.equal(new Set(ids).size, ids.length);
  }
  // the three starting outfits keep their labels; shop outfits follow them
  assert.deepEqual(
    OUTFITS.slice(0, 3).map((outfit) => outfit.label),
    ["Crop and flares", "Slip mini", "Faux fur"],
  );
});

test("validateLook accepts any combination of catalog ids", () => {
  assert.equal(
    validateLook({
      ...DEFAULT_LOOK,
      skin: "#633c29",
      hairStyle: "buns",
      outfit: "fur",
      shadow: "#8a5a3c",
    }),
    true,
  );
});

test("validateLook rejects non-objects", () => {
  for (const value of [null, undefined, 0, "look", [], true]) {
    assert.equal(validateLook(value), false);
  }
});

test("validateLook rejects missing, extra and off-catalog fields", () => {
  const { lips: _lips, ...missing } = DEFAULT_LOOK;
  assert.equal(validateLook(missing), false);
  assert.equal(validateLook({ ...DEFAULT_LOOK, hat: "beret" }), false);
  assert.equal(validateLook({ ...DEFAULT_LOOK, skin: "#000000" }), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, skin: "#00000" }), false);
  assert.equal(validateLook({ ...DEFAULT_LOOK, hairStyle: "mullet" }), false);
  assert.equal(validateLook({ ...DEFAULT_LOOK, outfitColor: 7 }), false);
  // Colors are shared across the wardrobe.
  assert.equal(validateLook({ ...DEFAULT_LOOK, outfitColor: "#1b1014" }), true);
});

test("validateLook ignores inherited fields", () => {
  const inherited: unknown = Object.create(DEFAULT_LOOK);
  assert.equal(validateLook(inherited), false);
});

test("isMood accepts the five moods only", () => {
  assert.deepEqual(
    MOODS.map((mood) => mood.id),
    ["idle", "pose", "dance", "sit", "lean"],
  );
  for (const mood of MOODS) assert.equal(isMood(mood.id), true);
  for (const value of ["run", "", null, 1, "Idle"]) {
    assert.equal(isMood(value), false);
  }
});

test("swimwear rooms dress the doll in the swimsuit slot, others do not", () => {
  const swim = { style: "one-piece", color: "#ff2f9a" } as const;
  assert.equal(swimFor({ swimwear: true }, swim), swim);
  assert.equal(swimFor({ swimwear: false }, swim), null);
  assert.equal(swimFor({}, swim), null);
});

test("expanded swimwear uses fitted garments and keeps the feminine chest covered", () => {
  assert.deepEqual(swimAssets("bikini", "feminine"), [
    { key: "swim", model: "swim-bikini", tuck: "tuck_bikini" },
  ]);
  assert.deepEqual(swimAssets("water-polo", "masculine"), [
    {
      key: "dress",
      model: "dress-water-polo-swimsuit",
      tuck: "tuck_water-polo-swimsuit",
    },
  ]);
  for (const style of [
    "shorts-bikini",
    "rash-guard",
    "trunks",
    "board-shorts",
  ] as const) {
    const pieces = swimAssets(style, "feminine");
    assert.deepEqual(
      pieces.map(({ key }) => key),
      ["top", "bottom"],
    );
    assert.equal(new Set(pieces.map(({ model }) => model)).size, 2);
  }
  assert.deepEqual(
    swimAssets("trunks", "masculine").map(({ key }) => key),
    ["bottom"],
  );
  assert.deepEqual(
    swimAssets("board-shorts", "masculine").map(({ key }) => key),
    ["bottom"],
  );
  for (const { id } of SWIMSUITS) {
    const swim = { style: id, color: "#34c0ae" };
    assert.deepEqual(decodeSwim(encodeSwim(swim)), swim);
  }
});

test("validateSwim accepts catalog swimsuits only", () => {
  assert.equal(validateSwim(DEFAULT_SWIM), true);
  for (const s of SWIMSUITS)
    assert.equal(validateSwim({ style: s.id, color: "#141018" }), true);
  for (const bad of [
    null,
    "bikini",
    [],
    { style: "thong", color: "#3fe0d0" },
    { style: "bikini", color: "red" },
    { style: "bikini" },
    { ...DEFAULT_SWIM, extra: 1 },
  ])
    assert.equal(validateSwim(bad), false, JSON.stringify(bad));
});

test("a look may carry a face code; looks without one stay valid", () => {
  assert.equal(validateLook({ ...DEFAULT_LOOK }), true);
  const code = encodeFace({ ...DEFAULT_FACE, lips: 0.6, figure: "curvy" });
  assert.equal(validateLook({ ...DEFAULT_LOOK, face: code }), true);
  assert.deepEqual(faceOf({ ...DEFAULT_LOOK, face: code }), {
    ...DEFAULT_FACE,
    lips: 0.6,
    figure: "curvy",
  });
  assert.deepEqual(faceOf(DEFAULT_LOOK), DEFAULT_FACE);
});

test("face codes round-trip every slider step, body and eye color", () => {
  for (let i = -10; i <= 10; i++) {
    const face = { ...DEFAULT_FACE, eyeSize: i / 10, jaw: (0 - i) / 10 || 0 };
    assert.deepEqual(decodeFace(encodeFace(face)), face);
  }
  for (const body of FIGURES)
    for (const eye of EYE_COLORS) {
      const face = { ...DEFAULT_FACE, figure: body.id, eyeColor: eye.id };
      assert.deepEqual(decodeFace(encodeFace(face)), face);
    }
  // out-of-range sliders clamp rather than corrupt the code
  assert.equal(decodeFace(encodeFace({ ...DEFAULT_FACE, nose: 4 }))?.nose, 1);
});

test("malformed face codes are rejected", () => {
  for (const bad of [
    "",
    "kkkkkk00x",
    "zkkkkk00",
    "kkkkkk90",
    "kkkkkk009999",
    3,
    null,
  ]) {
    assert.equal(decodeFace(bad), null);
    assert.equal(validateLook({ ...DEFAULT_LOOK, face: bad }), false);
  }
});

test("seeded NPC faces are stable, valid and varied", () => {
  const faces = Array.from({ length: 12 }, (_, i) => seededFace(i + 1));
  assert.deepEqual(seededFace(3), faces[2]);
  for (const f of faces) assert.notEqual(decodeFace(encodeFace(f)), null);
  assert.ok(new Set(faces.map(encodeFace)).size > 8);
});

test("seeded NPC makeup is stable, valid, and small seeds receive all traits with expected frequencies", () => {
  assert.deepEqual(seededMakeup(7), seededMakeup(7));

  const counts = {
    bindi: 0,
    hearing: 0,
    vitiligo: 0,
    birthmark: 0,
  };
  const seenBindi = new Set<string>();
  const seenHearing = new Set<string>();
  const seenVitiligo = new Set<string>();
  const seenBirthmark = new Set<string>();

  for (let seed = 1; seed <= 500; seed++) {
    const m = seededMakeup(seed);
    const code = encodeMakeup(m);
    assert.deepEqual(decodeMakeup(code), m);
    seenBindi.add(m.bindi);
    seenHearing.add(m.hearing);
    seenVitiligo.add(m.vitiligo);
    seenBirthmark.add(m.birthmark);
    if (m.bindi !== "none") counts.bindi++;
    if (m.hearing !== "none") counts.hearing++;
    if (m.vitiligo !== "none") counts.vitiligo++;
    if (m.birthmark !== "none") counts.birthmark++;
  }

  // All trait options are present among small seeds
  assert.deepEqual(Array.from(seenBindi).sort(), ["gold", "none", "red"]);
  assert.deepEqual(Array.from(seenHearing).sort(), ["beige", "none", "pink"]);
  assert.deepEqual(Array.from(seenVitiligo).sort(), [
    "light",
    "none",
    "patchy",
  ]);
  assert.deepEqual(Array.from(seenBirthmark).sort(), [
    "cafe-au-lait",
    "moles",
    "none",
    "port-wine",
  ]);

  // Expected frequencies across 500 seeds:
  // bindi: 2/7 (~143)
  // hearing: 2/8 (125)
  // vitiligo: 2/7 (~143)
  // birthmark: 3/7 (~214)
  assert.ok(
    counts.bindi > 100 && counts.bindi < 200,
    `bindi count ${counts.bindi} out of expected range`,
  );
  assert.ok(
    counts.hearing > 80 && counts.hearing < 170,
    `hearing count ${counts.hearing} out of expected range`,
  );
  assert.ok(
    counts.vitiligo > 100 && counts.vitiligo < 200,
    `vitiligo count ${counts.vitiligo} out of expected range`,
  );
  assert.ok(
    counts.birthmark > 160 && counts.birthmark < 270,
    `birthmark count ${counts.birthmark} out of expected range`,
  );
});

test("makeup codes round-trip and old looks wear the default", () => {
  const m = {
    ...DEFAULT_MAKEUP,
    liner: "graphic" as const,
    blush: "berry" as const,
    highlight: "icy" as const,
  };
  assert.deepEqual(decodeMakeup(encodeMakeup(m)), m);
  assert.equal(
    validateLook({ ...DEFAULT_LOOK, makeup: encodeMakeup(m) }),
    true,
  );
  assert.deepEqual(makeupOf({}), DEFAULT_MAKEUP);
  for (const bad of ["", "99999", "9999999", "abcdef", 5, null])
    assert.equal(validateLook({ ...DEFAULT_LOOK, makeup: bad }), false);
});

test("freckles and glasses ride in the makeup code; 6-digit codes still decode", () => {
  const m = {
    ...DEFAULT_MAKEUP,
    freckles: "lots" as const,
    glasses: "cat-eye" as const,
  };
  const code = encodeMakeup(m);
  assert.equal(code.length, 35);
  assert.deepEqual(decodeMakeup(code), m);
  // a code from before freckles and glasses: the same makeup, none of either
  const old = code.slice(0, 6);
  assert.deepEqual(decodeMakeup(old), {
    ...m,
    freckles: "none",
    glasses: "none",
  });
  assert.equal(decodeMakeup(`${code}0`), null);
});

test("skin marks and the monolid ride in the codes and fit the wire limit", () => {
  const m = {
    ...DEFAULT_MAKEUP,
    vitiligo: "patchy" as const,
    birthmark: "port-wine" as const,
  };
  const code = encodeMakeup(m);
  assert.deepEqual(decodeMakeup(code), m);
  // an 8-digit code from before skin marks: the same makeup, no marks
  assert.deepEqual(decodeMakeup(code.slice(0, 8)), {
    ...m,
    vitiligo: "none",
    birthmark: "none",
  });
  const face = { ...DEFAULT_FACE, eyeShape: "monolid" as const };
  assert.deepEqual(decodeFace(encodeFace(face)), face);
  const look = {
    ...DEFAULT_LOOK,
    makeup: code,
    face: encodeFace(face),
  };
  assert.equal(validateLook(look), true);
  // no new Look field: a full look stays within the 24-key wire limit
  assert.ok(Object.keys(look).length <= 16);
});

test("a bindi and hearing aids ride at the end of the makeup code; 10-digit codes still decode", () => {
  const m = {
    ...DEFAULT_MAKEUP,
    glasses: "round" as const,
    bindi: "gold" as const,
    hearing: "teal" as const,
  };
  const code = encodeMakeup(m);
  assert.deepEqual(decodeMakeup(code), m);
  assert.deepEqual(decodeMakeup(code.slice(0, 10)), {
    ...m,
    bindi: "none",
    hearing: "none",
    // an old round frame keeps its gold
    frameColor: "gold",
  });
  assert.equal(validateLook({ ...DEFAULT_LOOK, makeup: code }), true);
  assert.equal(decodeMakeup(code.slice(0, 10) + "9"), null);
});

test("sunglasses: a frame, its color and a lens tint ride at the end of the makeup code", () => {
  // one digit each, so every catalog holds ten at most
  for (const list of [FRAME_COLORS, LENSES])
    assert.ok(list.length <= 10, `${list.length} options`);
  // the frames from before stay where they were, so old codes keep them
  assert.deepEqual(
    GLASSES.slice(0, 4).map((g) => g.id),
    ["none", "round", "cat-eye", "square"],
  );
  assert.equal(DEFAULT_MAKEUP.lens, "clear");
  assert.equal(DEFAULT_MAKEUP.frameColor, "black");
  const m = {
    ...DEFAULT_MAKEUP,
    glasses: "aviator" as const,
    frameColor: "gold" as const,
    lens: "gradient-brown" as const,
  };
  const code = encodeMakeup(m);
  assert.deepEqual(decodeMakeup(code), m);
  // a 14-digit code from before frame colors and lenses: clear, in black
  assert.deepEqual(decodeMakeup(code.slice(0, 14)), {
    ...m,
    frameColor: "black",
    lens: "clear",
  });
  // the old frames keep the colors they were made in: gold rounds and pink
  // cat-eyes
  for (const [glasses, frameColor] of [
    ["round", "gold"],
    ["cat-eye", "pink"],
    ["square", "black"],
  ] as const)
    assert.equal(
      decodeMakeup(encodeMakeup({ ...DEFAULT_MAKEUP, glasses }).slice(0, 14))
        ?.frameColor,
      frameColor,
    );
  assert.equal(validateLook({ ...DEFAULT_LOOK, makeup: code }), true);
  // every lens and frame color has a swatch the mirror can show
  for (const o of [...LENSES, ...FRAME_COLORS])
    assert.ok(isColor(o.swatch), o.id);
});

test("the lipstick case holds 40+ shades from nude to bold", () => {
  assert.ok(LIPS.length >= 40, `${LIPS.length} lipsticks`);
  for (const lip of LIPS) assert.ok(isColor(lip.swatch), lip.id);
  assert.equal(new Set(LIPS.map((l) => l.swatch)).size, LIPS.length);
  // the first four are the closet's originals; saved looks still name them
  assert.deepEqual(
    LIPS.slice(0, 4).map((l) => l.id),
    [
      "lips-hot-pink-glam",
      "lips-burgundy-cherry",
      "lips-nude-pink-gloss",
      "lips-90s-caramel-ombre",
    ],
  );
});

test("metallic and glitter finishes join the old ones without moving them", () => {
  assert.deepEqual(
    GLOSSES.map((g) => g.id),
    ["matte", "satin", "glossy", "glass", "metallic", "glitter"],
  );
});

test("lip liner and lip style ride at the end of the makeup code; 12-digit codes still decode", () => {
  const m = {
    ...DEFAULT_MAKEUP,
    gloss: "glitter" as const,
    lipLiner: "overlined" as const,
    lipStyle: "ombre" as const,
  };
  const code = encodeMakeup(m);
  assert.equal(code.length, 35);
  assert.deepEqual(decodeMakeup(code), m);
  assert.deepEqual(decodeMakeup(code.slice(0, 12)), {
    ...m,
    lipLiner: "soft",
    lipStyle: "full",
  });
  assert.equal(DEFAULT_MAKEUP.lipLiner, "soft");
  assert.equal(DEFAULT_MAKEUP.lipStyle, "full");
  assert.equal(decodeMakeup(`${code.slice(0, 13)}9`), null);
  assert.equal(validateLook({ ...DEFAULT_LOOK, makeup: code }), true);
});

test("the longest makeup code fits the wire value the protocol allows", () => {
  const code = encodeMakeup({
    ...DEFAULT_MAKEUP,
    blush: "#123456",
    highlight: "#abcdef",
    lipLiner: "contrast",
    contour: "chiseled",
    lashColor: "white",
  });
  assert.ok(code.length <= MAX_MAKEUP_CODE, `${code.length} chars`);
});

test("lashes, cheek styles, bronzer, contour, aegyo sal, lower liner and liner and lash colors ride at the end of the makeup code; 16-digit codes still decode", () => {
  const m = {
    ...DEFAULT_MAKEUP,
    liner: "puppy" as const,
    lipStyle: "two-tone" as const,
    lashes: "doll" as const,
    blushStyle: "draped" as const,
    highlightStyle: "beam" as const,
    bronzer: "warm" as const,
    contour: "sculpted" as const,
    aegyoSal: "defined" as const,
    lowerLiner: "inner-wing" as const,
    linerColor: "cobalt" as const,
    lashColor: "burgundy" as const,
    lowerLashes: "doll" as const,
    freckles: "bridge" as const,
    birthmark: "mole-lip-l" as const,
  };
  const code = encodeMakeup(m);
  assert.equal(code.length, 35);
  assert.deepEqual(decodeMakeup(code), m);
  // a code saved before the choices: natural lashes, apples, classic
  // highlight, no bronzer and the soft contour every face wore
  assert.deepEqual(decodeMakeup(code.slice(0, 16)), {
    ...m,
    lashes: "natural",
    blushStyle: "apples",
    highlightStyle: "classic",
    bronzer: "none",
    contour: "soft",
    aegyoSal: "none",
    lowerLiner: "none",
    linerColor: "black",
    lashColor: "black",
    lowerLashes: "none",
  });
  assert.equal(decodeMakeup(`${code.slice(0, 20)}9`), null);
  assert.equal(validateLook({ ...DEFAULT_LOOK, makeup: code }), true);
});

test("custom RGB eyeliner and mascara colors round-trip and stay backward compatible", () => {
  const legacy = encodeMakeup({
    ...DEFAULT_MAKEUP,
    blush: "#123456",
    highlight: "#abcdef",
  });
  assert.equal(legacy.split("|").length, 3);
  assert.deepEqual(decodeMakeup(legacy), {
    ...DEFAULT_MAKEUP,
    blush: "#123456",
    highlight: "#abcdef",
  });

  const both = {
    ...DEFAULT_MAKEUP,
    linerColor: "#ff00aa",
    lashColor: "#00cc88",
  };
  const code = encodeMakeup(both);
  assert.deepEqual(decodeMakeup(code), both);
  assert.equal(validateLook({ ...DEFAULT_LOOK, makeup: code }), true);

  const allFour = {
    ...DEFAULT_MAKEUP,
    blush: "#112233",
    highlight: "#445566",
    linerColor: "#778899",
    lashColor: "#aabbcc",
  };
  const fullCode = encodeMakeup(allFour);
  assert.ok(fullCode.length <= MAX_MAKEUP_CODE, `${fullCode.length} chars`);
  assert.deepEqual(decodeMakeup(fullCode), allFour);
  assert.equal(validateLook({ ...DEFAULT_LOOK, makeup: fullCode }), true);

  // reject malformed 3- or 5-part color tails and invalid hex
  assert.equal(decodeMakeup(`${code.slice(0, 32)}|#112233||#445566`), null);
  assert.equal(decodeMakeup(`${code.slice(0, 32)}|||#xyz|`), null);
  assert.equal(
    decodeMakeup(`${code.slice(0, 32)}|#112233|#223344|#334455|#445566|`),
    null,
  );
});

test("face presets ride in the code; 8-character codes still decode", () => {
  const face = {
    ...DEFAULT_FACE,
    eyeShape: "hooded" as const,
    noseShape: "roman" as const,
    lipShape: "heart" as const,
    faceShape: "diamond" as const,
  };
  assert.deepEqual(decodeFace(encodeFace(face)), face);
  // An explicit old face code preserves its original proportions even when
  // the starting face changes; saved players must not be restyled on reload.
  assert.deepEqual(decodeFace("kkkkkk00"), {
    ...DEFAULT_FACE,
    eyeSize: 0,
    eyeTilt: 0,
    nose: 0,
    lips: 0,
    cheeks: 0,
    jaw: 0,
  });
});

test("piercings round-trip and old looks have none", () => {
  const p = {
    ...NO_PIERCINGS,
    lip: "gold-ring" as const,
    navel: "silver-stud" as const,
  };
  assert.deepEqual(decodePiercings(encodePiercings(p)), p);
  assert.equal(
    validateLook({ ...DEFAULT_LOOK, piercings: encodePiercings(p) }),
    true,
  );
  assert.deepEqual(piercingsOf(DEFAULT_LOOK), NO_PIERCINGS);
  for (const bad of ["", "9000", "00000", "a000", 0])
    assert.equal(validateLook({ ...DEFAULT_LOOK, piercings: bad }), false);
});

test("a swimsuit rides on the online look as a short code", () => {
  const swim = { style: "tankini", color: "#ff2f9a" } as const;
  const code = encodeSwim(swim);
  assert.deepEqual(decodeSwim(code), swim);
  assert.equal(validateLook({ ...DEFAULT_LOOK, swim: code }), true);
  for (const bad of ["tankini", "tankini|#nope", "x|#ff2f9a", "a|b|c", 4])
    assert.equal(validateLook({ ...DEFAULT_LOOK, swim: bad }), false);
});

test("pronouns are an optional pick from the list", () => {
  assert.ok(validateLook({ ...DEFAULT_LOOK, pronouns: "she/they" }));
  assert.ok(validateLook({ ...DEFAULT_LOOK, pronouns: "any pronouns" }));
  assert.ok(!validateLook({ ...DEFAULT_LOOK, pronouns: "<script>" }));
  assert.ok(!validateLook({ ...DEFAULT_LOOK, pronouns: undefined }));
  assert.ok(PRONOUNS.includes("they/them"));
});

test("a look can have a masculine body and a beard; old looks stay valid", () => {
  const man: Record<string, unknown> = {
    ...DEFAULT_LOOK,
    body: "masculine",
    beard: "short",
    hairStyle: "crop",
    outfit: "suit",
  };
  assert.equal(validateLook(man), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, body: "feminine" }), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, body: "robot" }), false);
  assert.equal(validateLook({ ...DEFAULT_LOOK, beard: "goatee-ish" }), false);
  // a look from before bodies existed has neither field, and is a woman's
  assert.equal(validateLook(DEFAULT_LOOK), true);
  assert.equal(bodyOf(DEFAULT_LOOK), "feminine");
  assert.ok(validateLook(man));
  assert.equal(bodyOf(man), "masculine");
});

test("close-cropped styles are pickable, valid and validate", () => {
  for (const id of ["buzz", "shaved-sides", "bald", "edges"] as const) {
    assert.ok(
      HAIR_STYLES.some((h) => h.id === id),
      id,
    );
    const look = { ...DEFAULT_LOOK, hairStyle: id };
    assert.ok(validateLook(look), id);
  }
  // two of them suit the men's short cuts; bald and edges are for anyone
  assert.ok(SHORT_CUTS.includes("buzz") && SHORT_CUTS.includes("shaved-sides"));
});

test("short cuts and menswear are in the closet's catalogs", () => {
  for (const id of ["crop", "textured", "swept", "fringe"])
    assert.ok(
      HAIR_STYLES.some((h) => h.id === id),
      id,
    );
  for (const id of [
    "denim-shirt",
    "striped-shirt",
    "puffer",
    "white-tee",
    "suit",
    "overalls",
  ])
    assert.ok(
      OUTFITS.some((o) => o.id === id),
      id,
    );
  assert.deepEqual(
    BEARDS.map((b) => b.id),
    ["none", "stubble", "short", "full"],
  );
});

test("men and women are separate dolls: a man's models carry the -m suffix", () => {
  assert.equal(modelSuffix(DEFAULT_LOOK), "");
  assert.equal(modelSuffix({ ...DEFAULT_LOOK, body: "feminine" }), "");
  assert.equal(modelSuffix({ ...DEFAULT_LOOK, body: "masculine" }), "-m");
});

test("prostheses ride in one more look field, within the wire limit", () => {
  const limbs = { ...NATURAL_LIMBS, legR: "prosthetic" as const };
  const code = encodeLimbs(limbs);
  assert.equal(code, "01");
  assert.deepEqual(decodeLimbs(code), limbs);
  assert.deepEqual(limbsOf(DEFAULT_LOOK), NATURAL_LIMBS);
  assert.equal(validateLook({ ...DEFAULT_LOOK, limbs: code }), true);
  for (const bad of ["", "0", "012", "02", "a0", 1, null])
    assert.equal(validateLook({ ...DEFAULT_LOOK, limbs: bad }), false);
  // every optional field at once still fits the 24-key wire limit
  const full = {
    ...DEFAULT_LOOK,
    face: encodeFace(DEFAULT_FACE),
    makeup: encodeMakeup(DEFAULT_MAKEUP),
    piercings: encodePiercings(NO_PIERCINGS),
    gait: "wheelchair",
    shoes: "boots",
    swim: "bikini-0",
    pronouns: "they/them",
    body: "masculine",
    beard: "full",
    limbs: code,
  };
  assert.ok(Object.keys(full).length <= 24, `${Object.keys(full).length} keys`);
});

// A bare face must survive saving without reassigning existing shadow styles.
test("no eyeshadow round-trips without changing saved glam makeup", () => {
  const bare = { ...DEFAULT_MAKEUP, shadowStyle: "none" as const };
  const code = encodeMakeup(bare);
  assert.equal(decodeMakeup(code)?.shadowStyle, "none");
  assert.equal(validateLook({ ...DEFAULT_LOOK, makeup: code }), true);
  for (const [index, style] of [
    "wash",
    "cut-crease",
    "smoky",
    "halo",
  ].entries()) {
    assert.equal(decodeMakeup(`22101${index}`)?.shadowStyle, style);
  }
});

// Removing an appended brow must not silently reject an appearance players saved.
test("expanded eyebrow choices validate without changing legacy IDs", () => {
  for (const brows of [
    "brows-natural-straight",
    "brows-soft-arch",
    "brows-full-straight",
    "brows-rounded",
    "brows-high-arch",
    "brows-angled",
  ])
    assert.equal(validateLook({ ...DEFAULT_LOOK, brows }), true, brows);
  assert.deepEqual(
    BROWS.slice(0, 4).map(({ id }) => id),
    [
      "brows-y2k-thin",
      "brows-fox-snatched",
      "brows-sculpted-espresso",
      "brows-feathered-honey",
    ],
  );
});

// Literal codes protect saved appearances from reordered preset catalogs.
test("legacy and expanded eye and lip shapes keep stable save codes", () => {
  for (const [code, eyeShape, lipShape] of [
    ["kkkkkk001040", "round", "wide"],
    ["kkkkkk005020", "monolid", "thin"],
    ["kkkkkk006050", "narrow", "rounded"],
    ["kkkkkk007060", "open", "cupid"],
    ["kkkkkk008070", "soft-almond", "top-full"],
    ["kkkkkk008080", "soft-almond", "bottom-full"],
  ]) {
    const face = decodeFace(code);
    assert.ok(face, code);
    assert.equal(face.eyeShape, eyeShape);
    assert.equal(face.lipShape, lipShape);
    assert.equal(encodeFace(face), code);
    const custom = { ...face, eyeColor: "#12ab34", noseLength: 0.6 };
    const saved = encodeFace(custom);
    assert.ok(saved.length <= 32);
    assert.deepEqual(decodeFace(saved), custom);
    assert.equal(validateLook({ ...DEFAULT_LOOK, face: saved }), true);
  }
});

test("validateLook validates optional browColor field", () => {
  // Legacy looks without browColor remain valid
  assert.equal(validateLook(DEFAULT_LOOK), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, browColor: undefined }), false);

  // Valid 6-digit RGB hex colors accepted
  assert.equal(validateLook({ ...DEFAULT_LOOK, browColor: "#1a120e" }), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, browColor: "#ff0077" }), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, browColor: "#000000" }), true);

  // Invalid colors rejected
  assert.equal(validateLook({ ...DEFAULT_LOOK, browColor: "black" }), false);
  assert.equal(validateLook({ ...DEFAULT_LOOK, browColor: "#fff" }), false);
  assert.equal(
    validateLook({ ...DEFAULT_LOOK, browColor: "#1a120eff" }),
    false,
  );
  assert.equal(validateLook({ ...DEFAULT_LOOK, browColor: "123456" }), false);
});

test("strangers wear a spread of glasses: frames, colors and sunglasses", () => {
  const frames = new Set<string>();
  const colors = new Set<string>();
  let shades = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const m = seededMakeup(seed);
    if (m.glasses === "none") continue;
    frames.add(m.glasses);
    colors.add(m.frameColor);
    if (m.lens !== "clear") shades++;
  }
  assert.ok(frames.size >= 6, `${frames.size} frames`);
  assert.ok(colors.size >= 6, `${colors.size} frame colors`);
  assert.ok(shades >= 20, `${shades} strangers in sunglasses`);
});

// The fine sliders grew from 6 to 14 letters; saves from before keep decoding
// with the newer sliders at 0, and trailing zeros are not written.
test("a face code with the older, shorter fine sliders still decodes", () => {
  const old = `${encodeFace(DEFAULT_FACE)}~m${"k".repeat(5)}`;
  assert.deepEqual(decodeFace(old), { ...DEFAULT_FACE, noseLength: 0.2 });
  const padded = `${encodeFace(DEFAULT_FACE)}~m${"k".repeat(13)}`;
  assert.deepEqual(decodeFace(padded), decodeFace(old));
  // iris size and limbal ring (#1689) made it 16 letters; 17 is too many
  assert.deepEqual(
    decodeFace(`${encodeFace(DEFAULT_FACE)}~${"k".repeat(14)}u`),
    { ...DEFAULT_FACE, irisSize: 1 },
  );
  assert.equal(
    decodeFace(`${encodeFace(DEFAULT_FACE)}~${"k".repeat(17)}`),
    null,
  );
  assert.equal(
    decodeFace(`${encodeFace(DEFAULT_FACE)}~m${"k".repeat(4)}v`),
    null,
  );
});

test("every face slider round-trips and the code stays within the wire limit", () => {
  const face = { ...DEFAULT_FACE };
  for (const [i, s] of FACE_SLIDERS.entries()) face[s.id] = i % 2 ? -0.7 : 0.9;
  assert.deepEqual(decodeFace(encodeFace(face)), face);
  assert.ok(encodeFace(face).length <= MAX_FACE_CODE);
  // zeros after the last used slider are dropped
  assert.equal(
    encodeFace({ ...DEFAULT_FACE, noseLength: 0.2 }),
    `${encodeFace(DEFAULT_FACE)}~m`,
  );
  // trailing zeros also shorten a face code with a custom iris color
  const iris = { ...face, eyeColor: "#123abc", cheekFullness: 0 };
  iris.eyeHeight = 0;
  iris.foreheadHeight = 0;
  assert.ok(encodeFace(iris).length <= MAX_FACE_CODE);
});

test("brow sliders ride as a four-letter code; looks without one wear the design as drawn", () => {
  const tune = { height: 0.5, tilt: -1, fullness: 0.2, length: 1 };
  const code = encodeBrowTune(tune);
  assert.equal(code.length, 4);
  assert.deepEqual(decodeBrowTune(code), tune);
  assert.deepEqual(browTuneOf({}), {
    height: 0,
    tilt: 0,
    fullness: 0,
    length: 0,
  });
  for (const bad of ["", "abc", "abcde", "buzz", "ab1d", 4, null])
    assert.equal(decodeBrowTune(bad), null, String(bad));
  assert.equal(validateLook({ ...DEFAULT_LOOK, browTune: code }), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, browTune: "zzzz" }), false);
  assert.equal(validateLook({ ...DEFAULT_LOOK, browTune: undefined }), false);
});

test("additional glasses retain one character and round-trip through makeup", () => {
  assert.equal(GLASSES.length, 16);
  const legacy = encodeMakeup({ ...DEFAULT_MAKEUP, glasses: "shield" });
  assert.equal(legacy[7], "9");
  for (const { id } of GLASSES) {
    const makeup = { ...DEFAULT_MAKEUP, glasses: id };
    const code = encodeMakeup(makeup);
    assert.equal(code.length, 35);
    assert.deepEqual(decodeMakeup(code), makeup);
    assert.ok(validateLook({ ...DEFAULT_LOOK, makeup: code }));
  }
  assert.equal(decodeMakeup(legacy.replace(/^./, "a")), null);
});

test("makeup digits are base 36, and a wide two-digit code lifts the cap past 36 options", () => {
  const code = encodeMakeup(DEFAULT_MAKEUP);
  // the liner catalog is full at ten: index 10 ("a") has no option yet, so
  // it is rejected rather than wrapped
  assert.equal(decodeMakeup(`a${code.slice(1)}`), null);
  // uppercase and symbols never decode
  assert.equal(decodeMakeup(`A${code.slice(1)}`), null);
  assert.equal(decodeMakeup(`${code.slice(0, 1)}-${code.slice(2)}`), null);
  // the glasses digit, the first past ten, still round-trips as a letter
  const last = GLASSES[GLASSES.length - 1];
  const m = { ...DEFAULT_MAKEUP, glasses: last.id };
  assert.deepEqual(decodeMakeup(encodeMakeup(m)), m);
  // a wide code ("!" then two digits a part) means the same as the narrow one
  const wide = `!${[...encodeMakeup(m)].map((d) => `0${d}`).join("")}`;
  assert.deepEqual(decodeMakeup(wide), m);
  // a shorter wide code leaves the missing parts at their defaults
  assert.deepEqual(decodeMakeup(wide.slice(0, 1 + 2 * 7)), {
    ...m,
    glasses: "none",
  });
  // odd length, an index past the catalog and a stray marker are malformed
  assert.equal(decodeMakeup(wide.slice(0, -1)), null);
  assert.equal(decodeMakeup(`!zz${wide.slice(3)}`), null);
  assert.equal(decodeMakeup(`!!${wide.slice(2)}`), null);
  // no catalog is past 36 yet, so codes stay narrow on the wire
  assert.ok(!code.startsWith("!"));
});

test("mesh lash looks keep natural first, round-trip and are told from card looks", () => {
  assert.equal(LASHES[0]?.id, "natural");
  const meshes = LASHES.filter((l) => isMeshLash(l.id));
  assert.equal(meshes.length, 5);
  assert.equal(isMeshLash("natural"), false);
  // past ten entries the code must still carry each one
  for (const { id } of LASHES) {
    const makeup = { ...DEFAULT_MAKEUP, lashes: id };
    assert.equal(decodeMakeup(encodeMakeup(makeup))?.lashes, id);
  }
});

test("redness, pigment and tan lines ride at the end of the makeup code; a 32-digit code has none", () => {
  const m = {
    ...DEFAULT_MAKEUP,
    redness: "rosacea" as const,
    pigment: "melasma" as const,
    tanLines: "sunglasses" as const,
  };
  const code = encodeMakeup(m);
  assert.equal(code.length, 35);
  assert.equal(code.slice(32), "211");
  assert.deepEqual(decodeMakeup(code), m);
  // a code saved before the three parts: clear skin, no tan line
  const old = decodeMakeup(code.slice(0, 32));
  assert.equal(old?.redness, "none");
  assert.equal(old?.pigment, "none");
  assert.equal(old?.tanLines, "none");
});

test("a right eye color rides as a second | segment; codes without one keep both eyes alike", () => {
  const two = { ...DEFAULT_FACE, eyeColorRight: "#3f7a4a" };
  const code = encodeFace(two);
  // the left eye wears a catalog color, so its segment is empty
  assert.ok(code.endsWith("||#3f7a4a"), code);
  assert.deepEqual(decodeFace(code), two);
  const custom = { ...two, eyeColor: "#123abc" };
  assert.deepEqual(decodeFace(encodeFace(custom)), custom);
  // one eye: no right segment, no eyeColorRight key
  assert.equal(
    "eyeColorRight" in (decodeFace(encodeFace(DEFAULT_FACE)) ?? {}),
    false,
  );
  // an empty left segment without a right color, a bad right color and a
  // third segment are malformed
  assert.equal(decodeFace(`${encodeFace(DEFAULT_FACE)}|`), null);
  assert.equal(decodeFace(`${encodeFace(DEFAULT_FACE)}||green`), null);
  assert.equal(decodeFace(`${code}|#000000`), null);
  // the longest face code (every slider, two custom irises) fits its field
  const full = Object.fromEntries(FACE_SLIDERS.map((s) => [s.id, 0.3]));
  const longest = encodeFace({ ...custom, ...full });
  assert.ok(longest.length <= 64, `${longest.length} chars`);
  assert.equal(validateLook({ ...DEFAULT_LOOK, face: longest }), true);
});

test("iris size and limbal ring are the last two fine sliders", () => {
  const face = { ...DEFAULT_FACE, irisSize: -0.5, limbalRing: 0.8 };
  const code = encodeFace(face);
  assert.equal(code.split("~")[1], `${"k".repeat(14)}fs`);
  assert.deepEqual(decodeFace(code), face);
  // a face from before the two sliders keeps the default iris
  const before = decodeFace(encodeFace(DEFAULT_FACE));
  assert.equal(before?.irisSize, 0);
  assert.equal(before?.limbalRing, 0);
});

test("an iris pattern rides as a ^ index; painted codes and old codes are unchanged", () => {
  // painted writes nothing, so every saved face encodes exactly as before
  assert.equal(encodeFace(DEFAULT_FACE).includes("^"), false);
  assert.equal(decodeFace(encodeFace(DEFAULT_FACE))?.irisPattern, "painted");
  assert.equal(DEFAULT_FACE.irisPattern, "painted");
  // every pattern round-trips, alone and with fine sliders and iris colors
  for (const [i, p] of IRIS_PATTERNS.entries()) {
    for (const extra of [
      {},
      { noseLength: 0.6 },
      { eyeColor: "#123abc", eyeColorRight: "#3f7a4a" },
    ]) {
      const face = { ...DEFAULT_FACE, ...extra, irisPattern: p.id };
      const code = encodeFace(face);
      assert.deepEqual(decodeFace(code), face, code);
      assert.equal(code.includes("^"), i > 0, code);
      assert.equal(validateLook({ ...DEFAULT_LOOK, face: code }), true, code);
    }
  }
  // a code written before the group existed decodes to the painted iris
  const old = encodeFace({ ...DEFAULT_FACE, eyeColor: "#123abc" });
  assert.equal(decodeFace(old)?.irisPattern, "painted");
  // an index past the catalog, a non-base-36 index and an empty one are junk
  const base = encodeFace(DEFAULT_FACE);
  for (const bad of ["^", "^zz", "^-1", "^A", "^0", "^1^2", "^1~a"])
    assert.equal(decodeFace(base + bad), null, bad);
  // the longest face code (every slider, two custom irises, a pattern) fits
  const full = Object.fromEntries(FACE_SLIDERS.map((s) => [s.id, 0.3]));
  const longest = encodeFace({
    ...DEFAULT_FACE,
    ...full,
    eyeColor: "#123abc",
    eyeColorRight: "#3f7a4a",
    irisPattern: IRIS_PATTERNS[IRIS_PATTERNS.length - 1].id,
  });
  assert.ok(longest.length <= 64, `${longest.length} chars`);
  assert.equal(validateLook({ ...DEFAULT_LOOK, face: longest }), true);
});

test("bow colors are available only on styles with an authored bow", () => {
  assert.equal(hairBowColor("bow-braids"), "#d15463");
  assert.equal(hairBowColor("polybit-pony"), "#2e2e2e");
  assert.equal(hairBowColor("polybit-waves"), undefined);
  assert.equal(hairBowColor("sleek-bob"), undefined);
});

test("bow colors validate without invalidating older looks", () => {
  assert.equal(validateLook(DEFAULT_LOOK), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, tieColor: "#123abc" }), true);
  for (const tieColor of [
    "original",
    "red",
    "#123",
    "#xyzxyz",
    null,
    undefined,
  ]) {
    assert.equal(validateLook({ ...DEFAULT_LOOK, tieColor }), false);
  }
});
