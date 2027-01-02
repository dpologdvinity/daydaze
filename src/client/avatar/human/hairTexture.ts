// Picks the hair model's texture size by model detail (#1176). Near hair
// ships at its authored map size (bob 3600 px, slick-pony 4096 px: right for
// the high and ultra tiers). scripts/hair-low-textures.mjs derives a
// `hair-<id>[-m]-1k.glb` twin, identical but for maps capped at 1024 px, for
// every style whose maps are larger, so the low tier never downloads or
// uploads the big ones. Styles without a twin use their single file.

/** Hair styles that have a 1024 px twin (the test checks them against disk). */
export const HAIR_WITH_LOW_TEXTURES: ReadonlySet<string> = new Set([
  "blunt-bob",
  "bob",
  "braided-pigtails",
  "coily-crop",
  "coils",
  "crew",
  "crop",
  "curl-halo",
  "curly-bob",
  "frizz-curls",
  "fishtail",
  "fringe",
  "ivy-league",
  "kinky-puff",
  "lob",
  "mid-curly",
  "messy-bun",
  "messy-french-braid",
  "pigtails",
  "polybit-pony",
  "polybit-waves",
  "puffs",
  "sidebob",
  "slick-back",
  "slick-pony",
  "spiral-curls",
  "swept",
  "textured",
  "top-knot",
]);

/** The hair file to load: the 1024 px twin (`-1k.glb`) on low model detail when
 * that style has one, else `url` unchanged. `url` ends "/hair-<style>[-m].glb". */
export function hairTextureUrl(url: string, detail: "low" | "high"): string {
  if (detail !== "low") return url;
  const m = /\/hair-([a-z0-9-]+?)(-m)?\.glb$/.exec(url);
  return m && HAIR_WITH_LOW_TEXTURES.has(m[1])
    ? url.replace(/\.glb$/, "-1k.glb")
    : url;
}
