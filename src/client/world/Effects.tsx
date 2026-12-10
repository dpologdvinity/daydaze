// The post stack (bloom, ambient occlusion, tone mapping). Its own chunk, so low-tier players never
// download postprocessing.
import {
  Bloom,
  EffectComposer,
  N8AO,
  SMAA,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { aoLook, type QualityTier } from "../../game/graphics.ts";
import type { RoomId } from "../../game/rooms.ts";
import { ColorGrading } from "../effects/ColorGrading.tsx";
import { DrunkPost } from "../effects/DrunkPost.tsx";
import { AutoExposure } from "./AutoExposure.tsx";
import { useDaylight } from "../city/daylight.ts";

/**
 * The post stack. `post` adds bloom and the vignette (not with `natural`), `ao` adds ambient
 * occlusion; tone mapping and the drunk pass are always in, since the
 * composer takes tone mapping over from the renderer.
 */
export default function Effects({
  room,
  post,
  ao,
  tier,
  bloom,
  natural,
}: {
  room: RoomId;
  post: boolean;
  ao: boolean;
  /** Sets how fine the occlusion is (aoLook). */
  tier: QualityTier;
  /** Bloom intensity (the Graphics menu's strength). */
  bloom: number;
  /** Neutral tone mapping and no vignette, instead of the stylized look. */
  natural: boolean;
}) {
  // 2x MSAA: at 1.5x resolution 4x samples cost more than they showed. The
  // occlusion pass reads the depth buffer, which MSAA cannot resolve, so with
  // it the edges are smoothed by SMAA instead. No halfRes: n8ao's half-size
  // target is a shim that three 0.187 rejects (it threw on every frame).
  const look = aoLook(tier);
  // by day the city's sun pushes every white wall and car past the bloom
  // threshold, so the glow waits for the neon (full strength indoors)
  const neon = useDaylight().neon;
  const glow = room === "city" ? 0.15 + 0.85 * neon : 1;
  return (
    <EffectComposer multisampling={ao ? 0 : 2}>
      {ao && (
        <N8AO
          aoRadius={look.radius}
          distanceFalloff={look.falloff}
          intensity={look.intensity}
          quality={look.quality}
        />
      )}
      {post && (
        <Bloom
          mipmapBlur
          luminanceThreshold={1 + 2 * (1 - glow)}
          luminanceSmoothing={0.2}
          intensity={bloom * glow}
          radius={0.72}
        />
      )}
      <DrunkPost room={room} />
      {natural && <AutoExposure />}
      <ToneMapping
        mode={natural ? ToneMappingMode.NEUTRAL : ToneMappingMode.AGX}
      />
      {natural && <ColorGrading />}
      {post && !natural && <Vignette offset={0.28} darkness={0.72} />}
      {ao && <SMAA />}
    </EffectComposer>
  );
}
