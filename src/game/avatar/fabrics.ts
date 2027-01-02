// The closet's fabrics: the cloth a garment can be cut from, shown in the
// garment's color. Pure data; the client draws or loads each one
// (src/client/avatar/human/fabricTextures.ts).

/** One fabric. "file" ones are CC0 maps in public/textures/fabrics/ (a grey
 * color map `<id>.webp`, normal map `<id>_n.webp` and optional packed
 * surface map `<id>_rm.webp`); "drawn" ones are
 * painted on a canvas at runtime and need no file. */
export interface Fabric {
  /** Also the texture file name unless a file fabric shares another set. */
  readonly id: string;
  /** The name shown in the closet. */
  readonly label: string;
  readonly kind: "file" | "drawn";
  /** Fabric ID whose file maps this fabric shares, with its own finish. */
  readonly fileId?: string;
  /** A packed roughness (green) and metalness (blue) texture is available. */
  readonly surface?: true;
  /** Tiles across a garment's UVs. */
  readonly repeat: number;
  /** How it catches light; absent means the garment's own feel. */
  readonly feel?: { readonly roughness: number; readonly metalness?: number };
}

/** Every fabric, in the closet's order. */
export const FABRICS: readonly Fabric[] = [
  { id: "denim", label: "Denim", kind: "file", repeat: 12 },
  { id: "cotton", label: "Cotton", kind: "file", repeat: 12 },
  {
    id: "knit",
    label: "Knit",
    kind: "file",
    repeat: 8,
    feel: { roughness: 0.95 },
  },
  { id: "plaid", label: "Plaid", kind: "drawn", repeat: 3 },
  {
    id: "tweed",
    label: "Tweed",
    kind: "file",
    repeat: 8,
    feel: { roughness: 0.9 },
  },
  {
    id: "terry",
    label: "Terry",
    kind: "file",
    repeat: 8,
    feel: { roughness: 0.95 },
  },
  {
    id: "leather",
    label: "Leather",
    kind: "file",
    repeat: 14,
    feel: { roughness: 0.42 },
  },
  {
    id: "satin",
    label: "Satin",
    kind: "file",
    surface: true,
    repeat: 12,
    feel: { roughness: 0.3 },
  },
  {
    id: "silk",
    label: "Silk",
    kind: "file",
    fileId: "satin",
    surface: true,
    repeat: 15,
    feel: { roughness: 0.42 },
  },
  {
    id: "wool",
    label: "Wool",
    kind: "file",
    surface: true,
    repeat: 8,
    feel: { roughness: 0.95 },
  },
  {
    id: "fur",
    label: "Faux fur",
    kind: "file",
    surface: true,
    repeat: 6,
    feel: { roughness: 0.95 },
  },
  {
    id: "mesh",
    label: "Sports mesh",
    kind: "file",
    surface: true,
    repeat: 10,
    feel: { roughness: 0.85 },
  },
  {
    id: "sequin",
    label: "Sequin",
    kind: "file",
    surface: true,
    // The individual discs should read at arm's length. Its packed roughness
    // already supplies the shine variation, so keep the multiplier moderate.
    repeat: 3,
    feel: { roughness: 0.8, metalness: 0.65 },
  },
  {
    id: "corduroy",
    label: "Corduroy",
    kind: "drawn",
    repeat: 5,
    feel: { roughness: 0.95 },
  },
  { id: "lace", label: "Lace", kind: "drawn", repeat: 4 },
  { id: "stripes", label: "Stripes", kind: "drawn", repeat: 3 },
  { id: "polka", label: "Polka dots", kind: "drawn", repeat: 3 },
  { id: "gingham", label: "Gingham", kind: "drawn", repeat: 3 },
  { id: "camo", label: "Camo", kind: "drawn", repeat: 2 },
  { id: "tiedye", label: "Tie-dye", kind: "drawn", repeat: 1 },
  { id: "houndstooth", label: "Houndstooth", kind: "drawn", repeat: 16 },
  { id: "floral", label: "Floral", kind: "drawn", repeat: 3 },
];

/** The catalog entry for an id, if it is one. */
export const fabric = (id: unknown): Fabric | undefined =>
  FABRICS.find((f) => f.id === id);

/** The shared weave for a material that has no player-selected fabric.
 * Source detail maps and any authored normal take precedence. */
export function defaultFabric(
  material: string | undefined,
): string | undefined {
  const kind = material?.split("_")[0];
  if (kind === "cloth" || kind === "canvas" || kind === "velour")
    return "cotton";
  return fabric(kind)?.kind === "file" ? kind : undefined;
}
