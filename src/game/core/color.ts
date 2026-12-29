// RGB color ids: the one check every look, wear and swim code uses for the
// colors that arrive from storage and the network.

/** True for a full `#rrggbb` hex color (exactly 7 characters, no alpha or
 * short form). Use it to validate values read from storage or the network. */
export function isColor(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^#[0-9a-fA-F]{6}$/.test(value) &&
    value.length === 7
  );
}
