// Image-based lighting from a Poly Haven HDRI, high tier only. The low tier
// renders nothing here and never downloads the file.
import { Environment } from "@react-three/drei";
import { Suspense } from "react";
import { useQuality } from "../../world/quality.ts";
import { useEmbedded } from "./embedded.ts";

/** High tier only: a Poly Haven CC0 HDRI (public/hdri/<file>.hdr) lights
 * skin, glass and the generated props with real reflections. */
export function HdriLight({
  file,
  intensity = 0.5,
  sky = 0,
}: {
  file: string;
  intensity?: number;
  /** Also show the panorama as the sky, at this brightness (0 leaves the
   * room's own background, for a room with no sky to show). */
  sky?: number;
}) {
  const embedded = useEmbedded();
  // inside the city, the city's own panorama lights the room
  if (useQuality() === "low" || embedded) return null;
  return (
    <Suspense fallback={null}>
      <Environment
        files={`/hdri/${file}.hdr`}
        environmentIntensity={intensity}
        background={sky > 0}
        backgroundIntensity={sky}
      />
    </Suspense>
  );
}
