// Meshy models (public/models/meshy/<folder>/<name>.glb) the client loads by a
// hard-coded name, other than the dishes (food/dishes.ts): the folder of each,
// so a test can check every file exists. Add a prop here before using it.
// Each key is the GLB's file stem and each value the folder it lives in; the
// `satisfies` union below lists the allowed folders, so a typo in one fails
// the typecheck. `meshyDir` turns a key into the `dir` the Prop helpers take.

/** Prop name to the folder (under public/models/meshy/) holding its GLB. */
export const MESHY_PROPS = {
  boodle: "food",
  "mango-crate": "mango",
  "bahay-kubo": "museum",
  jeepney: "museum",
  banig: "museum",
  "sari-sari": "museum",
  "starboard-boardwalk-gateway": "starboard-marina",
  "starboard-sail-monument": "starboard-marina",
  "starboard-tide-gauge": "starboard-marina",
  "daydaze-inshore-catch": "starboard-marina",
  "karaoke-moonnote": "karaoke",
  "starlight-race-comet-cup": "the-speedway",
  "boardwalk-arcade-star-roll": "boardwalk-arcade",
  "surf-shack-pearl-crest": "surf-shack",
  "daydaze-skatepark-moonshot": "skatepark",
  "daydaze-catwalk-golden-step": "the-catwalk",
  "pulse-ribbon-dj-booth": "club-pulse",
  "pulse-faceted-portal": "club-pulse",
  "pulse-suspended-light-crown": "club-pulse",
  "orbit-saturn-lounge-island": "orbit",
  "orbit-orrery-pendant": "orbit",
  "violet-hour-vitrine": "violet-hour",
  "la-noche-marigold-proscenium": "la-noche",
  "kamayan-hall-bamboo-proscenium": "kamayan-hall",
  "kamayan-hall-feast-centerpiece": "kamayan-hall",
  "daydaze-cookoff-golden-leaf": "kamayan-hall",
  "halo-halo-haus-sundae-pediment": "halo-halo-haus",
  "purple-pandesal-ube-display": "purple-pandesal-bakery",
  "little-manila-tagpi-market-canopy": "little-manila-market-street",
  "little-manila-sari-sari-corner-awning": "little-manila-market-street",
  "little-manila-plaza-capiz-luminaire": "little-manila-plaza",
  "little-manila-mango-leaf-bandstand": "little-manila-plaza",
  "east-district-jade-tile-moon-gate": "east-district-gate",
  "east-district-celestial-lantern-finial": "east-district-roofline",
  "botanical-finial": "arcade-square",
  "celestial-bay": "arcade-square",
  "orrery-crown": "glass-tower",
  "comet-spire": "glass-tower",
  "moon-glass-cupola": "museum",
  "terrace-sundial": "museum",
  "twilight-ziggurat": "exchange-block",
  "golden-hour-cornice": "exchange-block",
  "after-the-storm": "gallery-44",
  "viridian-fold": "gallery-44",
  "glow-bowl-celestial-strike": "glow-bowl",
  "black-cherry-salon": "velvet-room",
  "champagne-eclipse": "velvet-room",
  "smoke-and-amber": "velvet-room",
  "starlight-coaster-roof-crest": "starlight-coaster",
  "starlight-coaster-queue-portal": "starlight-coaster",
  "fairground-mango-comet-cart": "fairground-midway",
  "kiddie-land-star-signal": "kiddie-land",
  "starship-ride-marquee-sculpture": "starship-ride",
  "skylark-feather-bar": "the-skylark",
  "skylark-star-pergola": "the-skylark",
  "jazz-club-brass-wall-sculpture": "jazz-club",
  "back-room-sunburst-fireplace": "back-room",
  "galleria-celestial-runway-backdrop": "starlight-galleria",
  "galleria-halo-pedestal": "starlight-galleria",
  "vinyl-vault-sound-crown": "vinyl-vault",
  "espresso-lab-celestial-roaster": "espresso-lab",
  "sucre-patisserie-ribbon-counter": "sucre-patisserie",
  "petal-parlor-botanical-fan": "petal-stem",
  "thrift-temple-rail": "thrift-temple",
  "rewind-video-moon-display": "rewind-video",
  "beachside-conch-shower": "beachside",
  "beachside-shell-seat": "beachside",
  "lagoon-links-pearl-obstacle": "lagoon-links",
  "lagoon-links-shell-cup": "lagoon-links",
  "copper-leaf-canopy": "vesper-hotel",
  "catalpa-roof-planter": "vesper-hotel",
  "city-trust-medallion": "city-trust",
  "fairground-pride-celestial-float": "pride-parade-float",
  "sugar-rush-twisted-ribbon-tree": "sugar-rush",
  "sugar-rush-candy-moon": "sugar-rush",
  "haunted-astronomers-clock": "haunted-house",
  "haunted-mirror-transom": "haunted-house",
  "meteor-roof-pavilion": "skydeck",
  "celestial-roof-stone-blockout": "skydeck",
} as const satisfies Record<
  string,
  | "food"
  | "mango"
  | "museum"
  | "starboard-marina"
  | "karaoke"
  | "the-speedway"
  | "boardwalk-arcade"
  | "surf-shack"
  | "skatepark"
  | "the-catwalk"
  | "club-pulse"
  | "orbit"
  | "violet-hour"
  | "la-noche"
  | "kamayan-hall"
  | "halo-halo-haus"
  | "purple-pandesal-bakery"
  | "little-manila-market-street"
  | "little-manila-plaza"
  | "east-district-gate"
  | "east-district-roofline"
  | "arcade-square"
  | "glass-tower"
  | "exchange-block"
  | "gallery-44"
  | "glow-bowl"
  | "velvet-room"
  | "fairground-midway"
  | "kiddie-land"
  | "starlight-coaster"
  | "starship-ride"
  | "the-skylark"
  | "jazz-club"
  | "back-room"
  | "starlight-galleria"
  | "vinyl-vault"
  | "espresso-lab"
  | "sucre-patisserie"
  | "petal-stem"
  | "thrift-temple"
  | "rewind-video"
  | "beachside"
  | "lagoon-links"
  | "vesper-hotel"
  | "city-trust"
  | "skydeck"
  | "pride-parade-float"
  | "sugar-rush"
  | "haunted-house"
>;

/** A prop name listed in MESHY_PROPS. */
export type MeshyProp = keyof typeof MESHY_PROPS;

/** The `dir` the Prop helpers take for `name`'s GLB. */
export const meshyDir = (name: MeshyProp): string =>
  `meshy/${MESHY_PROPS[name]}`;
