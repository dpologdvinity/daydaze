// Where each glasses frame's fitted model lives (art/doll/blender/eyewear.py
// builds them; scripts/optimize-doll.sh ships them to public/models/doll/).
import type { Makeup } from "../../../game/avatar/look.ts";

/** The model of a frame, for the woman's doll (`suffix` "") or the man's ("-m"). */
export function glassesUrl(
  style: Exclude<Makeup["glasses"], "none">,
  suffix: string,
): string {
  return `/models/doll/glasses-${style}${suffix}.glb`;
}
