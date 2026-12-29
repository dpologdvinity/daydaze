// The sky of an outdoor daytime room: on the high tier the real partly cloudy
// panorama the city uses (public/hdri), which lights the room and is its
// backdrop; on the low tier, and inside the city (whose own sky shows), the
// gradient dome (RoomSky), so no tier downloads the panorama it cannot afford.

import { useQuality } from "../../world/quality.ts";
import { useEmbedded } from "./embedded.ts";
import { HdriLight } from "./HdriLight.tsx";
import { RoomSky } from "./RoomSky.tsx";

/** The partly cloudy panorama's file name (public/hdri/<file>.hdr). */
const DAY_SKY = "kloofendal_48d_partly_cloudy_puresky";

/**
 * The sky for an outdoor daytime room: the HDRI panorama on the high and
 * ultra tiers, the gradient dome on the low tier or when the room is drawn
 * inside the city (see `embedded.ts`).
 */
export function DaySky({
  horizon,
  intensity = 0.7,
  sky = 1.3,
}: {
  /** The dome's horizon color (match the room's fog). */
  horizon: string;
  /** How strongly the panorama lights the room. */
  intensity?: number;
  /** How bright the panorama shows as the sky. */
  sky?: number;
}) {
  const low = useQuality() === "low";
  const embedded = useEmbedded();
  if (low || embedded) return <RoomSky horizon={horizon} />;
  return <HdriLight file={DAY_SKY} intensity={intensity} sky={sky} />;
}
