// Doll readiness checking for rendering and capture synchronization.

/** The set of part keys that have finished loading (a Set or Map works). */
export type WornParts = {
  has(key: string): boolean;
};

export type RequiredParts = {
  /** The worn garments (or the swimsuit), each tracked under its key. */
  garments?: readonly { key: string }[] | undefined;
  hair?: string | null | undefined;
  shoes?: string | null | undefined;
};

/**
 * Checks whether all parts the doll wears (every garment, hair, shoes, and
 * her jewelry when `jewelry` holds a code) have loaded. A doll stays hidden
 * while any worn part is still downloading so body tuck morphs and sole lift
 * do not draw premature sunken geometry, and jewelry does not pop in late.
 */
export function isDollReady(
  worn: WornParts,
  parts: RequiredParts,
  jewelry?: string,
): boolean {
  return (
    (!jewelry || worn.has("jewelry")) &&
    (parts.garments ?? []).every((g) => worn.has(g.key)) &&
    (!parts.hair || worn.has("hair")) &&
    (!parts.shoes || worn.has("shoes"))
  );
}
