// Tests for choosing which screenshot shots a pull request attaches.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  UI_ALLOWLIST,
  dollAssetShots,
  knownShots,
  pickShots,
  pickSpotsFromDiff,
  pickableShots,
  shotsForInput,
} from "./pr-shots.ts";
import { expandShots } from "./shot-plan.ts";

const KNOWN = [
  "city-walk-in-karaoke",
  "aquarium",
  "club-pulse",
  "city-day",
  "plaza",
  "hud-city",
];

test("the picker reads both NUL-delimited and newline-delimited paths on stdin", () => {
  for (const delimiter of ["\0", "\n"]) {
    const shots = execFileSync(
      process.execPath,
      ["--experimental-strip-types", "scripts/shots/pr-shots.ts"],
      {
        cwd: new URL("../../", import.meta.url),
        encoding: "utf8",
        input: ["README.md", "src/client/ui/panels/CityMap.tsx", ""].join(
          delimiter,
        ),
      },
    );
    assert.equal(shots.trim(), "city-map", JSON.stringify(delimiter));
  }
});

test("a room folder maps to its shot, by name or by alias", () => {
  assert.deepEqual(
    pickShots(["src/client/rooms/water/aquarium/Tank.tsx"], KNOWN),
    ["aquarium"],
  );
  assert.deepEqual(
    pickShots(["src/client/rooms/nightlife/pulse/Floor.tsx"], KNOWN),
    ["club-pulse"],
  );
});

test("city, avatar and UI code each map to one representative shot", () => {
  assert.deepEqual(
    pickShots(
      [
        "src/client/city/CityScene.tsx",
        "src/client/avatar/Doll.tsx",
        "src/client/ui/Hud.tsx",
      ],
      KNOWN,
    ),
    ["city-day", "plaza", "hud-city"],
  );
});

test("shots are deduplicated, must exist, and are capped at six", () => {
  assert.deepEqual(
    pickShots(
      [
        "src/client/city/a.ts",
        "src/client/city/b.ts",
        "src/client/rooms/nope/x.ts",
      ],
      KNOWN,
    ),
    ["city-day"],
  );
  const many = Array.from({ length: 9 }, (_, i) => `s${i}`);
  const files = many.map((s) => `src/client/rooms/${s}/x.ts`);
  assert.equal(pickShots(files, many).length, 6);
});

test("docs and unmapped code attach nothing", () => {
  assert.deepEqual(pickShots(["README.md", "src/net/x.ts"], KNOWN), []);
});

test("knownShots reads literal shot names and ignores other name: strings", () => {
  const src = `{ name: "plaza", query: "" }, getByRole("img", { name: "3D room view" })`;
  assert.deepEqual(knownShots(src), ["plaza"]);
});

test("knownShots reads helper-defined and mapped shot names", () => {
  const sample = `
    actionStrip("acid-peak", "query", () => {}, () => {}),
    lineupShot("together-kiss", "emote=kiss", "together"),
    petShot("pet-city", "room=city", "husky", "Biscuit"),
    homeShot("apartment-furnished", []),
    walkStrip("walk-feminine-short", "feminine", "click"),
    firefightStrip("firefight-laser", "room=laser-tag", "Suit up"),
    seatStrip("seat-bench-sit", "dome-bench-0", "sit", -1),
    wheelSheet("car-wheels"),
    jeepneyRoll("jeepney-wheels"),
    trafficClose("car-traffic-close-night", 23),
    ...(
      [
        ["dance-headspin", "Breaking", "Head spin"],
        ["dance-uprock", "Breaking", "Uprock"],
      ] as const
    ).map(([name, style, move]) => actionStrip(name, "query", () => {}, () => {})),
    ...(["Whisper", "Laughing"] as const).map((emote) =>
      actionStrip(\`emote-\${emote === "Whisper" ? "whisper" : "laugh"}\`, "query", () => {}, () => {}),
    ),
  `;
  const shots = knownShots(sample);
  assert.ok(shots.includes("acid-peak"));
  assert.ok(shots.includes("together-kiss"));
  assert.ok(shots.includes("pet-city"));
  assert.ok(shots.includes("apartment-furnished"));
  assert.ok(shots.includes("walk-feminine-short"));
  assert.ok(shots.includes("firefight-laser"));
  assert.ok(shots.includes("seat-bench-sit"));
  assert.ok(shots.includes("car-wheels"));
  assert.ok(shots.includes("jeepney-wheels"));
  assert.ok(shots.includes("car-traffic-close-night"));
  assert.ok(shots.includes("dance-headspin"));
  assert.ok(shots.includes("dance-uprock"));
  assert.ok(shots.includes("emote-whisper"));
  assert.ok(shots.includes("emote-laugh"));
});

test("knownShots expands a list mapped into a templated name", () => {
  const src =
    '...(["final", "scoreboard"] as const).map((stage) => ({\n    name: `trivia-night-${stage}`,';
  assert.deepEqual(knownShots(src), [
    "trivia-night-final",
    "trivia-night-scoreboard",
  ]);
});

test("knownShots extracts helper-defined shots from scripts/shots/screenshots.ts", () => {
  const src = readFileSync("scripts/shots/screenshots.ts", "utf8");
  const shots = knownShots(src);
  assert.ok(shots.includes("dance-headspin"));
  assert.ok(shots.includes("apartment-furnished"));
  assert.ok(shots.includes("pet-city"));
  assert.ok(shots.includes("together-kiss"));
  assert.ok(shots.includes("car-wheels"));
  assert.ok(shots.includes("acid-peak"));
  assert.ok(shots.includes("trivia-night-scoreboard"));
  assert.ok(shots.includes("street-food-icecream-van-high"));
  for (const body of ["feminine", "masculine"])
    for (const style of ["maxi", "gown", "sundress"])
      assert.ok(shots.includes(`wardrobe-${style}-${body}`));
  assert.ok(shots.length > 290);
});

test("the imported food vendor models select their dedicated street views", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  assert.deepEqual(
    pickShots(["public/models/meshy/street/ny-hotdog-cart-lo.glb"], known),
    ["street-food-cart", "street-food-cart-high"],
  );
  assert.deepEqual(
    pickShots(
      ["public/models/meshy/street/sketchfab-food-truck-lo.glb"],
      known,
    ),
    ["street-food-truck", "street-food-truck-high"],
  );
  assert.deepEqual(
    pickShots(["public/models/meshy/street/vendor-sushi-plates-lo.glb"], known),
    ["street-food-sushi", "street-food-sushi-high"],
  );
  assert.deepEqual(
    pickShots(["public/models/meshy/street/panipuri-cart.glb"], known),
    ["street-food-panipuri", "street-food-panipuri-high"],
  );
  assert.deepEqual(
    pickShots(["public/models/meshy/street/avika-grill.glb"], known),
    ["street-food-grill", "street-food-grill-high"],
  );
  assert.deepEqual(
    pickShots(
      ["public/models/meshy/street/vendor-vegetable-rack-lo.glb"],
      known,
    ),
    ["street-food-produce-display", "street-food-produce-display-high"],
  );
  assert.deepEqual(
    pickShots(["public/models/meshy/street/vendor-asian-dishes.glb"], known),
    ["street-food-market-dishes", "street-food-market-dishes-high"],
  );
});

test("the grow station's models select the normal, closer and higher-quality shots", () => {
  const shots = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  const picked = pickShots(
    [
      "public/models/home-grow/cannabis-mature-hq.glb",
      "public/models/home-grow/cannabis-mature.glb",
      "public/models/home-grow/cannabis-young.glb",
      "src/client/inventory/pouchDesk.ts",
      "src/client/rooms/home/Apartment.tsx",
      "src/client/rooms/home/apartmentbuild/GrowStation.tsx",
      "src/client/rooms/shared/game3d/workClip.ts",
      "src/client/ui/panels/ApartmentPanel.tsx",
    ],
    shots,
  );
  for (const shot of [
    "apartment-grow",
    "apartment-grow-close",
    "apartment-grow-high",
  ]) {
    assert.ok(shots.includes(shot), shot);
    assert.ok(picked.includes(shot), shot);
  }
});

test("the fruit stand distance model selects a close street view", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  assert.deepEqual(
    pickShots(["public/models/meshy/street/fruit-stand-lo.glb"], known),
    ["fruit-stand-detail", "fruit-stand-detail-high"],
  );
});

test("the shared order panel and the shift rules map to the pay-slip shot", () => {
  const known = [...KNOWN, "barista-pay-slip"];
  for (const file of [
    "src/client/rooms/shared/OrderPanel.tsx",
    "src/client/rooms/shared/orderSession.ts",
    "src/game/shifts.ts",
  ])
    assert.deepEqual(pickShots([file], known), ["barista-pay-slip"], file);
});

test("the closet's wardrobe code maps to the closet shot", () => {
  assert.deepEqual(
    pickShots(
      ["src/client/ui/wardrobe/WardrobePicker.tsx", "src/game/wardrobe.ts"],
      [...KNOWN, "closet-wardrobe"],
    ),
    ["closet-wardrobe"],
  );
});

test("the Green Haze couches map to the seated couch shot", () => {
  assert.deepEqual(
    pickShots(["src/game/greenHaze.ts"], [...KNOWN, "green-haze-couch-sit"]),
    ["green-haze-couch-sit"],
  );
});

test("the Green Haze stock assets prioritize the high-quality close-up", () => {
  assert.deepEqual(
    pickShots(
      ["public/models/green-haze/cannabis-plant.glb"],
      [...KNOWN, "green-haze", "green-haze-stock"],
    ),
    ["green-haze-stock", "green-haze"],
  );
});

test("the hunger and thirst HUD maps to its own shot", () => {
  assert.deepEqual(
    pickShots(["src/game/food/needs.ts"], [...KNOWN, "hungry-hud"]),
    ["hungry-hud"],
  );
});

test("the karaoke songbook's genre shelves map to the genres shot", () => {
  assert.deepEqual(
    pickShots(
      ["src/game/karaoke/book/tango.ts"],
      [...KNOWN, "karaoke-songbook-genres"],
    ),
    ["karaoke-songbook-genres"],
  );
});

test("the weekly boards panel shows its own shot, not the generic HUD one", () => {
  assert.deepEqual(
    pickShots(
      ["src/client/ui/panels/WeeklyBoards.tsx"],
      [...KNOWN, "weekly-board"],
    ),
    ["weekly-board"],
  );
});

test("Progression maps to menu-ladders and rank-up", () => {
  const known = [...KNOWN, "menu-ladders", "rank-up"];
  assert.deepEqual(pickShots(["src/client/ui/panels/Progression.tsx"], known), [
    "menu-ladders",
    "rank-up",
  ]);
  assert.deepEqual(pickShots(["src/game/progression/activities.ts"], known), [
    "menu-ladders",
    "rank-up",
  ]);
});

test("PrizeCard and prizeDesk map to prize-card", () => {
  const known = [...KNOWN, "prize-card"];
  assert.deepEqual(pickShots(["src/client/ui/panels/PrizeCard.tsx"], known), [
    "prize-card",
  ]);
  assert.deepEqual(pickShots(["src/client/ui/state/prizeDesk.ts"], known), [
    "prize-card",
  ]);
  assert.deepEqual(pickShots(["src/game/prizes.ts"], known), ["prize-card"]);
});

test("GameMenu maps to menu-ladders and city-menu", () => {
  const known = [...KNOWN, "menu-ladders", "city-menu"];
  assert.deepEqual(pickShots(["src/client/ui/menus/GameMenu.tsx"], known), [
    "menu-ladders",
    "city-menu",
  ]);
});

test("ShopPanel and shopRequest map to shop-panel", () => {
  const known = [...KNOWN, "shop-panel"];
  assert.deepEqual(pickShots(["src/client/ui/panels/ShopPanel.tsx"], known), [
    "shop-panel",
  ]);
  assert.deepEqual(pickShots(["src/client/ui/state/shopRequest.ts"], known), [
    "shop-panel",
  ]);
  assert.deepEqual(pickShots(["src/game/shop.ts"], known), ["shop-panel"]);
});

test("on-demand UI panels map to their respective shots", () => {
  const known = [
    ...KNOWN,
    "city-map",
    "event-calendar",
    "collections",
    "fish-journal",
    "graphics-menu",
    "streak-panel",
    "closet-mirror",
    "plate-rush-app",
    "credits",
    "friends-panel",
    "card-table",
    "shoplift-panel",
    "party-invite",
    "duel-invite",
    "race-invite",
    "ride-invite",
    "together-invite",
    "cook-off-invite",
    "peer-card",
    "weed-shop-panel",
  ];
  for (const [file, shot] of [
    ["src/client/net/PartyPanel.tsx", "party-invite"],
    ["src/client/net/DuelPanel.tsx", "duel-invite"],
    ["src/client/net/RacePanel.tsx", "race-invite"],
    ["src/client/net/RidePanel.tsx", "ride-invite"],
    ["src/client/net/TogetherPanel.tsx", "together-invite"],
    ["src/client/net/CookOffInvite.tsx", "cook-off-invite"],
    ["src/client/net/PeerCard.tsx", "peer-card"],
    ["src/client/inventory/PouchPanel.tsx", "weed-shop-panel"],
    ["src/client/inventory/WeedShopPanel.tsx", "weed-shop-panel"],
  ] as const)
    assert.deepEqual(pickShots([file], known), [shot]);
  assert.deepEqual(pickShots(["src/client/ui/panels/CityMap.tsx"], known), [
    "city-map",
  ]);
  assert.deepEqual(
    pickShots(["src/client/ui/state/cityMapRequest.ts"], known),
    ["city-map"],
  );
  assert.deepEqual(
    pickShots(["src/client/ui/panels/EventCalendar.tsx"], known),
    ["event-calendar"],
  );
  assert.deepEqual(pickShots(["src/client/ui/panels/Collections.tsx"], known), [
    "collections",
    "fish-journal",
  ]);
  assert.deepEqual(
    pickShots(["src/client/ui/menus/GraphicsPanel.tsx"], known),
    ["graphics-menu"],
  );
  assert.deepEqual(pickShots(["src/client/ui/panels/StreakPanel.tsx"], known), [
    "streak-panel",
  ]);
  assert.deepEqual(
    pickShots(["src/client/ui/wardrobe/MirrorPanel.tsx"], known),
    ["closet-mirror"],
  );
  assert.deepEqual(pickShots(["src/client/ui/phone/DeliveryApp.tsx"], known), [
    "plate-rush-app",
  ]);
  assert.deepEqual(pickShots(["src/client/ui/menus/CreditsPanel.tsx"], known), [
    "credits",
  ]);
  assert.deepEqual(pickShots(["src/client/net/FriendsPanel.tsx"], known), [
    "friends-panel",
  ]);
  assert.deepEqual(pickShots(["src/client/net/AccountPanel.tsx"], known), [
    "friends-panel",
  ]);
  assert.deepEqual(pickShots(["src/client/ui/panels/CardTable.tsx"], known), [
    "card-table",
  ]);
  assert.deepEqual(
    pickShots(["src/client/ui/panels/ShopliftPanel.tsx"], known),
    ["shoplift-panel"],
  );
});

test("every component under src/client/ui/ has a mapped shot or is explicitly allowlisted", () => {
  const allKnown = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );

  function findTsxFiles(dir: string): string[] {
    const entries = readdirSync(dir, { withFileTypes: true });
    const files: string[] = [];
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) files.push(...findTsxFiles(full));
      else if (entry.name.endsWith(".tsx")) files.push(full);
    }
    return files;
  }

  const componentFiles = findTsxFiles("src/client/ui");
  assert.ok(componentFiles.length > 0);

  for (const file of componentFiles) {
    const base = file.split("/").pop() ?? "";
    if (UI_ALLOWLIST.has(base)) continue;
    const shots = pickShots([file], allKnown);
    const nonFallback = shots.filter((s) => s !== "hud-city");
    assert.ok(
      nonFallback.length > 0,
      `${file} has no mapped shot and is not in UI_ALLOWLIST`,
    );
  }
});

test("pickableShots keeps the known names pickShots can attach", () => {
  const got = pickableShots(
    [...KNOWN, "unmapped-shot-example"],
    ["pulse", "plaza", "Aquarium.tsx"],
  );
  assert.deepEqual(got.sort(), [
    "aquarium",
    "city-day",
    "city-walk-in-karaoke",
    "club-pulse",
    "hud-city",
    "plaza",
  ]);
});

test("walk-in rules, Overlay and RoomAudio attach the in-venue shot", () => {
  // the shot must really exist, or the CLI filters it out
  const real = knownShots(readFileSync("scripts/shots/screenshots.ts", "utf8"));
  assert.ok(real.includes("city-walk-in-karaoke"));
  for (const f of [
    "src/game/city/buildings/walkIns.ts",
    "src/client/ui/hud/Overlay.tsx",
    "src/client/RoomAudio.tsx",
  ]) {
    assert.ok(pickShots([f], real).includes("city-walk-in-karaoke"), f);
  }
});

test("a change to spot placement attaches the registered spot shots", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  for (const file of [
    "spots",
    "layout",
    "street/poles",
    "buildings/clutter",
    "street/streetPieces",
  ]) {
    const got = pickShots([`src/game/city/${file}.ts`], known);
    assert.ok(got.includes("spot-pulse"), file);
    assert.ok(got.includes("spot-arcade-square"), file);
  }
});

test("the vending menu maps to a capture standing at the machine", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  assert.deepEqual(pickShots(["src/client/vending/VendingMenu.tsx"], known), [
    "vending-menu",
  ]);
});

test("real facade code adds storefront window shots", () => {
  const known = [...KNOWN, "storefront-skylark", "storefront-galleria"];
  assert.deepEqual(
    pickShots(["src/client/city/buildings/realFacade.ts"], known),
    ["city-day", "storefront-skylark", "storefront-galleria"],
  );
});

test("doll body GLBs and build scripts pick shots matching their asset category", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  const bodyExpected = [
    "doll-straight-jeans-boots",
    "jewelry-sets-men",
    "doll-wear-men",
    "doll-wear-mix",
  ];
  for (const file of [
    "public/models/doll/body.glb",
    "public/models/doll/body-m.glb",
    "public/models/doll/body-lo.glb",
    "public/models/doll/body-m-lo.glb",
    "art/doll/blender/build_doll.py",
  ]) {
    assert.deepEqual(pickShots([file], known), bodyExpected, file);
  }
  assert.deepEqual(pickShots(["art/doll/blender/refit_hair.py"], known), [
    "hair-women-1",
    "hair-women-1-back",
    "hair-men-1",
    "hair-men-1-back",
    "closet-hair-tiles",
  ]);
  assert.deepEqual(pickShots(["art/doll/blender/pack_hair.py"], known), [
    "hair-women-1",
    "hair-women-1-back",
    "hair-men-1",
    "hair-men-1-back",
    "closet-hair-tiles",
  ]);
  assert.deepEqual(pickShots(["art/doll/blender/doll_outfits.py"], known), [
    "doll-wear-mix",
    "doll-wear-men",
    "doll-straight-jeans-boots",
    "doll-tights",
  ]);
  assert.deepEqual(pickShots(["art/doll/blender/footwear.py"], known), [
    "doll-footwear-walk",
    "doll-footwear-men",
    "doll-straight-jeans-boots",
    "doll-straight-jeans-boots-pose",
  ]);
  assert.deepEqual(
    pickShots(["art/doll/blender/test_refit_detail.py"], known),
    [],
  );
});

test("specialized doll build scripts select the shots for their asset category", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  for (const [script, expected] of [
    [
      "jewelry.py",
      ["jewelry-sets", "jewelry-sets-men", "jewelry-necks", "jewelry-ears"],
    ],
    ["eyewear.py", ["glasses-1", "glasses-2", "glasses-men", "closet-glasses"]],
    ["fitted_hats.py", ["doll-headwear", "doll-brimmed-hats"]],
    [
      "carried.py",
      ["doll-bags", "doll-bags-men", "doll-carried-1", "doll-carried-men"],
    ],
    [
      "mocap.py",
      [
        "walk-feminine-short",
        "walk-swagger-short",
        "doll-wear-dance",
        "move-start",
      ],
    ],
    [
      "skin_detail.py",
      ["doll-face", "doll-face-3q", "doll-face-men", "doll-face-deep"],
    ],
  ] as const) {
    assert.deepEqual(
      pickShots([`art/doll/blender/${script}`], known),
      expected,
      script,
    );
  }
});

test("specific doll GLBs emit targeted front and back lineup shots", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  const hair = pickShots(["public/models/doll/hair-bangs-top-knot.glb"], known);
  assert.deepEqual(hair, [
    "name=item-hair-bangs-top-knot-front&lineup=1&asset=hair-bangs-top-knot&adult=1&studio=1&cam=0,1.50,1.25&target=0,1.45,0",
    "name=item-hair-bangs-top-knot-back&lineup=1&asset=hair-bangs-top-knot&adult=1&studio=1&cam=0,1.50,-1.25&target=0,1.45,0",
  ]);
  const hairM = pickShots(
    ["public/models/doll/hair-bangs-top-knot-m.glb"],
    known,
  );
  assert.deepEqual(hairM, [
    "name=item-hair-bangs-top-knot-m-front&lineup=1&asset=hair-bangs-top-knot&men=1&adult=1&studio=1&cam=0,1.58,1.25&target=0,1.53,0",
    "name=item-hair-bangs-top-knot-m-back&lineup=1&asset=hair-bangs-top-knot&men=1&adult=1&studio=1&cam=0,1.58,-1.25&target=0,1.53,0",
  ]);
  for (const file of [
    "public/models/doll/hat-beanie.glb",
    "public/models/doll/bag-tote.glb",
    "public/models/doll/legwear-fishnet.glb",
    "public/models/doll/top-baby-tee-m.glb",
    "public/models/doll/shoes-knee-high-boots.glb",
  ]) {
    const tokens = dollAssetShots(file);
    assert.ok(tokens && tokens.length === 2, file);
    const expanded = expandShots(tokens, (n) => known.includes(n));
    assert.equal(expanded.length, 2, file);
    assert.ok(
      expanded.every((s) => s.lineup === true),
      file,
    );
  }
  // jewelry, glasses and straight-jeans keep their dedicated category/regression shots
  assert.deepEqual(pickShots(["public/models/doll/jewelry-hoops.glb"], known), [
    "jewelry-sets",
    "jewelry-ears",
    "jewelry-necks",
  ]);
  assert.deepEqual(pickShots(["public/models/doll/glasses-round.glb"], known), [
    "glasses-1",
    "glasses-2",
    "closet-glasses",
  ]);
  assert.deepEqual(
    pickShots(["public/models/doll/bottom-straight-jeans.glb"], known),
    ["doll-straight-jeans-boots", "doll-straight-jeans-boots-pose"],
  );
  // shoe GLBs keep their pose-specific clipping shots alongside front/back views
  assert.deepEqual(
    pickShots(["public/models/doll/shoes-knee-high-boots.glb"], known),
    [
      "name=item-shoes-knee-high-boots-front&lineup=1&asset=shoes-knee-high-boots&adult=1&studio=1&cam=0,0.45,1.8&target=0,0.30,0",
      "name=item-shoes-knee-high-boots-back&lineup=1&asset=shoes-knee-high-boots&adult=1&studio=1&cam=0,0.45,-1.8&target=0,0.30,0",
      "doll-footwear-walk",
      "doll-footwear-sit",
    ],
  );
  assert.deepEqual(
    pickShots(["public/models/doll/shoes-biker-boots-m.glb"], known),
    [
      "name=item-shoes-biker-boots-m-front&lineup=1&asset=shoes-biker-boots&men=1&adult=1&studio=1&cam=0,0.53,1.8&target=0,0.38,0",
      "name=item-shoes-biker-boots-m-back&lineup=1&asset=shoes-biker-boots&men=1&adult=1&studio=1&cam=0,0.53,-1.8&target=0,0.38,0",
      "doll-footwear-men",
    ],
  );
  assert.ok(
    dollAssetShots("public/models/doll/shoes-pirate-boots-m-hi.glb")?.every(
      (token) => token.includes("asset=shoes-pirate-boots&men=1&quality=ultra"),
    ),
  );
  // low-detail (-lo) twins do not reuse full-detail close-up tokens
  assert.equal(dollAssetShots("public/models/doll/hair-bob-lo.glb"), null);
  assert.deepEqual(pickShots(["public/models/doll/hair-bob-lo.glb"], known), [
    "hair-women-1",
    "hair-women-1-back",
    "hair-close-women-back",
  ]);
  assert.deepEqual(pickShots(["public/closet/hair-bob.webp"], known), [
    "closet-hair-tiles",
  ]);
});

test("courier jacket variants select their fitted outfit captures", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  assert.deepEqual(
    pickShots(
      [
        "public/models/doll/outer-courier-jacket-lo.glb",
        "public/models/doll/outer-courier-jacket-m-lo.glb",
        "public/models/doll/outer-courier-jacket.glb",
        "public/models/doll/outer-courier-jacket-m.glb",
      ],
      known,
    ),
    ["courier-jacket", "courier-jacket-men"],
  );
});

test("single-file room components map to their room shots", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  assert.deepEqual(pickShots(["src/client/rooms/water/Aquarium.tsx"], known), [
    "aquarium",
  ]);
  assert.deepEqual(
    pickShots(["src/client/rooms/nightlife/ArcadeBar.tsx"], known),
    ["arcade-bar"],
  );
  assert.deepEqual(pickShots(["src/client/rooms/nightlife/Pulse.tsx"], known), [
    "club-pulse",
  ]);
  assert.deepEqual(
    pickShots(["src/client/rooms/activities/Studio.tsx"], known),
    ["music-studio"],
  );
  assert.deepEqual(
    pickShots(["src/client/rooms/water/AmusementPark.tsx"], known),
    ["amusement-park-wide"],
  );
  assert.deepEqual(
    pickShots(["src/client/rooms/activities/Skatepark.tsx"], known),
    ["skatepark", "skatepark-trophy"],
  );
  assert.deepEqual(pickShots(["src/game/skatepark.ts"], known), [
    "skatepark",
    "skatepark-trophy",
  ]);
});

test("UI stylesheets and avatar sub-areas map to what they style or render", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  assert.deepEqual(pickShots(["src/client/ui/styles/closet.css"], known), [
    "closet-mirror",
    "closet-wardrobe",
  ]);
  assert.deepEqual(pickShots(["src/client/ui/styles/menu.css"], known), [
    "city-menu",
    "hud-menu-settings",
  ]);
  assert.deepEqual(pickShots(["src/client/avatar/faceTexture.ts"], known), [
    "doll-face",
    "doll-face-3q",
    "doll-face-men",
    "plaza-face",
  ]);
  assert.deepEqual(pickShots(["src/client/avatar/DressingStudio.tsx"], known), [
    "closet-mirror",
    "closet-wardrobe",
  ]);
  assert.deepEqual(pickShots(["src/client/avatar/pose.ts"], known), [
    "doll-wear-pose",
    "dance-pulse",
  ]);
});

test("test-only files do not attach screenshots", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  assert.deepEqual(pickShots(["src/game/city/spots.test.ts"], known), []);
  assert.deepEqual(pickShots(["src/game/ubeBakery.test.ts"], known), []);
  assert.deepEqual(pickShots(["art/doll/blender/test_outfits.py"], known), []);
});

test("model, room and client visual directories are covered by PR screenshots", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  for (const [file, expected] of [
    ["public/models/doll/textures/doll-face.png", "doll-face"],
    ["public/models/doll/fishnet-mask.webp", "doll-tights"],
    ["public/models/cars/sedan.glb", "cars-lineup"],
    ["public/models/animals/deer.glb", "zoo"],
    ["public/models/meshy/street/lamp.glb", "little-manila-market-street"],
    ["src/client/rooms/shops/food/RamenShop.tsx", "bistro"],
    ["src/client/rooms/shared/LedFloor.tsx", "club-pulse"],
    ["src/client/rooms/shared/Bottles.tsx", "rooftop-bar"],
    ["src/client/rooms/shared/Dishes.tsx", "bistro"],
    ["src/client/rooms/shared/TriviaHost.tsx", "trivia-night-round"],
    ["src/client/rooms/shared/game3d/Ball.tsx", "minigame-from-world"],
    ["src/client/rooms/real/RoofSky.tsx", "rooftop-bar"],
    ["src/client/effects/Glow.tsx", "city-night"],
    ["src/client/creatures/Fish.tsx", "reef-dive"],
    ["src/client/styles.css", "hud-city"],
  ] as const) {
    const got = pickShots([file], known);
    assert.ok(got.includes(expected), `${file} -> [${got.join(", ")}]`);
  }
});

test("pickShots round-robins across files so one file does not crowd out another", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  const got = pickShots(
    ["src/game/city/layout.ts", "src/client/rooms/water/Aquarium.tsx"],
    known,
  );
  assert.ok(got.includes("aquarium"), got.join(", "));
  assert.equal(got.length, 6);
});

test("pickSpotsFromDiff emits spot query tokens for changed city building ids", () => {
  const diff = [
    "diff --git a/src/game/city/layout.ts b/src/game/city/layout.ts",
    "@@ -10,2 +10,2 @@",
    '-  { id: "bakery-ube", x: 1, z: 2 },',
    '+  { id: "bakery-ube", x: 3, z: 4 },',
    '+  { id: "unknown-id", x: 0, z: 0 },',
    "diff --git a/src/client/ui/Hud.tsx b/src/client/ui/Hud.tsx",
    '+  { id: "patisserie-main" }',
  ].join("\n");
  assert.deepEqual(pickSpotsFromDiff(diff, ["bakery-ube", "patisserie-main"]), [
    "spot=bakery-ube&view=full",
  ]);
});

test("diff-aware selection puts changed city spots first and falls back without a match", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "daydaze-picker-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "city.diff");
  const input = "src/game/city/layout.ts\0src/client/ui/panels/CityMap.tsx\0";
  const base = shotsForInput(input);

  assert.deepEqual(shotsForInput(input, file), base);
  writeFileSync(
    file,
    [
      "diff --git a/src/game/city/layout.ts b/src/game/city/layout.ts",
      '+  { id: "unknown-building" },',
    ].join("\n"),
  );
  assert.deepEqual(shotsForInput(input, file), base);

  writeFileSync(
    file,
    [
      "diff --git a/src/game/city/layout.ts b/src/game/city/layout.ts",
      '+  { id: "pixel-arcade" },',
    ].join("\n"),
  );
  const withSpot = shotsForInput(input, file);
  assert.equal(withSpot[0], "spot=pixel-arcade&view=full");
  assert.deepEqual(withSpot.slice(1), base.slice(0, 5));
});

test("PR captures every changed hairstyle including its far twin on both bodies", () => {
  const styles = [
    "bob",
    "waves",
    "crop",
    "puffs",
    "lob",
    "fringe",
    "top-knot",
    "braided-tieback",
  ];
  const files = styles.flatMap((id) =>
    ["", "-m", "-lo", "-m-lo"].map(
      (suffix) => `public/models/doll/hair-${id}${suffix}.glb`,
    ),
  );
  const planned = shotsForInput(files.join("\0"))
    .map((shot) => new URLSearchParams(shot))
    .filter((shot) => shot.get("review") === "1");
  assert.equal(planned.length, styles.length * 2);
  for (const id of styles)
    for (const lod of ["near", "far"]) {
      assert.ok(
        planned.some(
          (shot) => shot.get("styles") === id && shot.get("lod") === lod,
        ),
        `${id} ${lod}`,
      );
    }
});

test("the home aquascape folder maps to the apartment aquarium shot", () => {
  assert.deepEqual(
    pickShots(
      ["src/client/rooms/home/aquascape/Tank.tsx"],
      [...KNOWN, "apartment-aquarium"],
    ),
    ["apartment-aquarium"],
  );
});

test("bakery mechanics and canvas select the active cake workshop shot", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  assert.deepEqual(
    pickShots(["src/client/rooms/shops/food/cakes/BakeryCakePanel.tsx"], known),
    ["cake-workshop"],
  );
  assert.deepEqual(
    pickShots(["src/client/rooms/shops/food/cakes/CakePreview.tsx"], known),
    ["cake-workshop"],
  );
  assert.deepEqual(
    pickShots(
      ["src/game/hobbies/cakeBaking.ts", "src/game/hobbies/cakeDesign.ts"],
      known,
    ),
    ["cake-workshop"],
  );
});

test("plaza pop-up scene and schedule map to each actual live occurrence", () => {
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  const popups = [
    "city-street-performer",
    "city-traveling-merchant",
    "city-popup-party",
  ];
  for (const file of [
    "src/client/city/events/PopUpEvents.tsx",
    "src/game/city/events/popups.ts",
    "src/game/city/events/popupMerchant.ts",
  ])
    assert.deepEqual(pickShots([file], known), popups);
  const panel = pickShots(["src/client/ui/panels/CityEventPopup.tsx"], known);
  for (const shot of popups) assert.ok(panel.includes(shot), shot);
});
