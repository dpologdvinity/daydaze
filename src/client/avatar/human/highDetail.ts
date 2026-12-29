// Original-density variants for Realistic quality. Distant dolls use the regular LOD files.
// `HumanDoll.tsx` asks `highDetailUrl` for each garment's URL; the `-hi.glb`
// files are produced by the garment pipeline under `art/doll/` and shipped to
// `public/models/doll/`.
// Garment file stems (no "-m", no ".glb") that ship a source-density "-hi"
// twin next to the LOD file. Add a stem here only after its -hi.glb exists.
/** The stems that have a `-hi.glb` twin. */
const HIGH_DETAIL_MODELS: ReadonlySet<string> = new Set([
  "bottom-toigo-tiered-skirt",
  "bottom-elvs-pleated-plaid-mini-skirt",
  "bottom-elvs-disco-pants-double-ruffles",
  "bottom-elvs-gored-elephant-pants",
  "bottom-elvs-male-trouser-with-chain",
  "bottom-mindfront-male-trousers-2",
  "bottom-elvs-male-trouser-short-1",
  "bottom-elvs-male-trouser-short-2",
  "bottom-elvs-retro-girly-shorts1",
  "outer-elvs-hooded-sweat-jacket1",
  "top-elvs-ladies-tank1",
  "top-elvs-male-athletic-tank1",
  "dress-aethelraed-flapper-dress",
  "dress-toigo-dress-with-tiered-skirt",
  "dress-toigo-keyhole-neck-dress",
  "dress-toigo-shift-dress",
  "dress-elvs-crochet-baby-doll",
  "dress-elvs-double-handkerchief-halter-dress",
  "dress-elvs-fashion-stylized-qipoa",
  "dress-elvs-frilled-party-dress",
  "dress-elvs-fringe-off-shoulder-dress",
  "dress-elvs-goddess-dress2",
  "dress-elvs-goddess-dress3",
  "dress-elvs-goddess-dress4",
  "dress-elvs-goddess-dress5",
  "dress-elvs-goddess-dress6",
  "dress-elvs-goddess-dress7",
  "dress-elvs-goddess-dress8",
  "dress-elvs-halter-dress-long",
  "dress-elvs-halter-dress-mini",
  "dress-elvs-halter-dress-tiered",
  "outer-elvs-ladies-apron",
  "dress-mindfront-f-dress-03",
  "dress-mindfront-f-dress-05",
  "dress-mindfront-f-dress-09",
  "dress-elvs-all-tied-up-bikini",
  "top-elvs-bandeau-swimwear-top-1",
  "top-elvs-camisole1",
  "glove-culturalibre-hero-heroine-gloves-2",
  "glove-culturalibre-hero-heroine-gloves-3",
  "glove-culturalibre-hero-heroine-gloves-4",
  "shoes-hero-boots-1",
  "shoes-hero-boots-2",
  "shoes-hero-boots-3",
  "shoes-hero-boots-4",
  "shoes-hero-boots-5",
  "shoes-heroine-boots-1",
  "shoes-heroine-boots-2",
  "shoes-heroine-boots-3",
  "shoes-heroine-boots-4",
  "shoes-male-boots",
  "shoes-pirate-boots",
  "shoes-toigo-flats",
]);

/** The URL to load for a garment model: the `-hi.glb` twin when `realistic` is
 * on and that model has one (the `-m` masculine suffix is ignored when looking
 * it up), else `url` unchanged. Callers use it only for near dolls. */
export function highDetailUrl(url: string, realistic: boolean): string {
  if (!realistic) return url;
  const filename = url.split("/").at(-1) ?? "";
  const model = filename.replace(/(?:-m)?\.glb$/, "");
  return HIGH_DETAIL_MODELS.has(model) ? url.replace(/\.glb$/, "-hi.glb") : url;
}
