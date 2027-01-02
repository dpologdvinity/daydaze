// Chooses the jewelry mesh's clothing-fit morph from measured garment coverage
// and the piece's rest drop. The outermost covering layer takes precedence.
import type { JewelryPiece, JewelrySlot } from "./jewelry.ts";
import type { GarmentId, Wear } from "./wardrobe.ts";

/** Depth of the front opening below the neck joint, in meters (negative for
 * a high collar); null if the garment has no front coverage in the neck area.
 * Sleeve flags describe cloth over each body's wrist section. */
export type GarmentCoverage = {
  neckline: number | null;
  sleeveL: boolean;
  sleeveR: boolean;
  neckClearance: number;
  wristClearanceL: number;
  wristClearanceR: number;
};

/** Each body has its own measured coverage and necklace/choker drop. */
export type JewelryFitProfile = {
  garments: Partial<Record<GarmentId, GarmentCoverage>>;
  drops: Partial<Record<JewelryPiece, number>>;
};

/** Shape keys exported on jewelry that can sit over different clothing layers. */
export type JewelryFit = "over_top" | "over_outer" | "over_sleeve";

/** Fit a piece to what is actually worn, leaving exposed skin and other slots
 * at the original drape. A low/open outer neckline can expose the top below. */
export function jewelryFit(
  piece: JewelryPiece,
  slot: JewelrySlot,
  wear: Wear,
  profile: JewelryFitProfile,
): JewelryFit | null {
  const outer = wear.outer && profile.garments[wear.outer.id];
  const under = wear.dress ?? wear.top;
  const inner = under && profile.garments[under.id];
  if (slot === "wristL" || slot === "wristR") {
    const side = slot === "wristL" ? "sleeveL" : "sleeveR";
    return outer?.[side] || inner?.[side] ? "over_sleeve" : null;
  }
  if (slot !== "neck" && slot !== "chest") return null;
  const drop = profile.drops[piece];
  if (drop === undefined) return null;
  // Include collars within one 5 mm sampling interval of the fabric edge.
  const edge = drop + (slot === "neck" ? 0.005 : 0);
  if (outer?.neckline != null && edge >= outer.neckline) return "over_outer";
  if (inner?.neckline != null && edge >= inner.neckline) return "over_top";
  return null;
}

/** Place short jewelry just below a high garment edge, leaving room for
 * the collar during neck and head motion. Move the entire authored ring
 * together; longer pendants retain their original drop. */
export function jewelryFitVerticalOffset(
  piece: JewelryPiece,
  slot: JewelrySlot,
  wear: Wear,
  profile: JewelryFitProfile,
): number {
  if (slot !== "neck" && slot !== "chest") return 0;
  const fit = jewelryFit(piece, slot, wear, profile);
  if (!fit) return 0;
  const garment = fit === "over_outer" ? wear.outer : (wear.dress ?? wear.top);
  const edge = garment && profile.garments[garment.id]?.neckline;
  const drop = profile.drops[piece];
  if (edge == null || drop === undefined || edge > 0.02 || drop > 0.055)
    return 0;
  const depth = slot === "neck" ? 0.02 : 0.045;
  return (
    Math.round(Math.max(-0.025, Math.min(0, drop - edge - depth)) * 1000) / 1000
  );
}

/** Scale the fit target by the measured thickness of the covering garment.
 * Template targets provide 15/40 mm at the neck and 8 mm at the wrist;
 * keep a 2 mm margin over the actual cloth, including bulky cuffs. A short
 * piece dropped below the neck edge also expands radially by that drop. */
export function jewelryFitScale(
  fit: JewelryFit,
  slot: JewelrySlot,
  wear: Wear,
  profile: JewelryFitProfile,
  verticalOffset = 0,
): number {
  const outer = wear.outer && profile.garments[wear.outer.id];
  const under = wear.dress ?? wear.top;
  const inner = under && profile.garments[under.id];
  if (fit === "over_sleeve") {
    const side = slot === "wristL" ? "wristClearanceL" : "wristClearanceR";
    return Math.max(
      1,
      (Math.max(outer?.[side] ?? 0, inner?.[side] ?? 0) + 0.002) / 0.008,
    );
  }
  const thickness =
    fit === "over_outer" ? outer?.neckClearance : inner?.neckClearance;
  const nominal = fit === "over_outer" ? 0.04 : 0.015;
  return Math.max(1, ((thickness ?? 0) + 0.002 - verticalOffset) / nominal);
}

/** Both shipped body profiles, fetched once by the renderer. */
export type JewelryFitProfiles = {
  "": JewelryFitProfile;
  "-m": JewelryFitProfile;
};

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Guard the measured data before it can influence a mesh. */
function isCoverage(value: unknown): value is GarmentCoverage {
  return (
    typeof value === "object" &&
    value !== null &&
    "neckline" in value &&
    (value.neckline === null || finite(value.neckline)) &&
    "sleeveL" in value &&
    typeof value.sleeveL === "boolean" &&
    "sleeveR" in value &&
    typeof value.sleeveR === "boolean" &&
    "neckClearance" in value &&
    finite(value.neckClearance) &&
    "wristClearanceL" in value &&
    finite(value.wristClearanceL) &&
    "wristClearanceR" in value &&
    finite(value.wristClearanceR)
  );
}

function isProfile(value: unknown): value is JewelryFitProfile {
  return (
    typeof value === "object" &&
    value !== null &&
    "garments" in value &&
    typeof value.garments === "object" &&
    value.garments !== null &&
    Object.values(value.garments).every(isCoverage) &&
    "drops" in value &&
    typeof value.drops === "object" &&
    value.drops !== null &&
    Object.values(value.drops).every(finite)
  );
}

export function isJewelryFitProfiles(
  value: unknown,
): value is JewelryFitProfiles {
  return (
    typeof value === "object" &&
    value !== null &&
    "" in value &&
    isProfile(value[""]) &&
    "-m" in value &&
    isProfile(value["-m"])
  );
}
