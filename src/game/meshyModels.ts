// Meshy models (public/models/meshy/<folder>/<name>.glb) the client loads by a
// hard-coded name, other than the dishes (food/dishes.ts): the folder of each,
// so a test can check every file exists. Add a prop here before using it.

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
  "galleria-celestial-runway-backdrop": "starlight-galleria",
  "galleria-halo-pedestal": "starlight-galleria",
  "vinyl-vault-sound-crown": "vinyl-vault",
  "espresso-lab-celestial-roaster": "espresso-lab",
  "sucre-patisserie-ribbon-counter": "sucre-patisserie",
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
  | "starlight-galleria"
  | "vinyl-vault"
  | "espresso-lab"
  | "sucre-patisserie"
>;

export type MeshyProp = keyof typeof MESHY_PROPS;

/** The `dir` the Prop helpers take for `name`'s GLB. */
export const meshyDir = (name: MeshyProp): string =>
  `meshy/${MESHY_PROPS[name]}`;
