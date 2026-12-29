// The post stack (bloom, ambient occlusion, tone mapping). Its own chunk, so
// low-tier players never download postprocessing. Mounted by World.tsx, which
// picks the switches from the Graphics settings.
import {
  Bloom,
  EffectComposer,
  N8AO,
  SMAA,
  ToneMapping,
  Vignette,
  Noise,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { aoLook, type QualityTier } from "../../game/graphics.ts";
import type { RoomId } from "../../game/rooms.ts";
import { sunMeshStore } from "../city/sunShaftsState.ts";
import { ColorGrading } from "../effects/ColorGrading.tsx";
import { DrunkPost } from "../effects/DrunkPost.tsx";
import {
  CityGodRays,
  DrivingMotionBlur,
  FilmGrainAndLens,
  PlayerDepthOfField,
} from "../effects/FilmCameraPost.tsx";
import { AutoExposure } from "./AutoExposure.tsx";
import { useDaylight } from "../city/weather/daylight.ts";
import type { Player } from "./PlayerController.tsx";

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
  shafts,
  dof,
  motionBlur,
  film,
  player,
}: {
  room: RoomId;
  /** Bloom, vignette and the optional film passes. */
  post: boolean;
  /** Ambient occlusion. */
  ao: boolean;
  /** Sets how fine the occlusion is (aoLook). */
  tier: QualityTier;
  /** Bloom intensity (the Graphics menu's strength). */
  bloom: number;
  /** Neutral tone mapping and no vignette, instead of the stylized look. */
  natural: boolean;
  /** Sun shafts, drawn only in the city while the sun is on screen. */
  shafts: boolean;
  /** Depth of field that focuses on the player. */
  dof: boolean;
  /** Motion blur while driving. */
  motionBlur: boolean;
  /** Film grain and lens effects. */
  film: boolean;
  /** The player, for depth-of-field focus. */
  player: Player;
}) {
  // 2x MSAA: at 1.5x resolution 4x samples cost more than they showed. The
  // occlusion pass (plus GodRays and DepthOfField) reads the depth buffer, which
  // MSAA cannot resolve, so with any of them the edges are smoothed by SMAA
  // instead. No halfRes: n8ao's half-size target is a shim that three 0.187
  // rejects (it threw on every frame).
  const look = aoLook(tier);
  const { sunMesh } = sunMeshStore.use();
  const shaftsActive = post && shafts && room === "city" && sunMesh !== null;
  const needsDepth = ao || (post && (shaftsActive || dof));
  // by day the city's sun pushes every white wall and car past the bloom
  // threshold, so the glow waits for the neon (full strength indoors)
  // and after dark it stays moderate: at full strength the lit windows of a
  // block of towers bloom into a haze over the whole frame
  const neon = useDaylight().neon;
  const city = room === "city";
  const glow = city ? 0.15 + 0.25 * neon : 1;
  // only the neon, lamps and the brightest windows bloom in the city: the
  // mipmap blur spreads anything over the threshold into a haze over the frame
  const threshold = city ? 1 + 2 * (1 - glow) + 1.5 * neon : 1;
  return (
    <EffectComposer
      multisampling={needsDepth ? 0 : 2}
      autoClear={!shaftsActive}
    >
      {ao && (
        <N8AO
          aoRadius={look.radius}
          distanceFalloff={look.falloff}
          intensity={look.intensity}
          quality={look.quality}
        />
      )}
      {shaftsActive && <CityGodRays />}
      {post && dof && <PlayerDepthOfField player={player} />}
      {post && motionBlur && <DrivingMotionBlur />}
      {post && (
        <Bloom
          mipmapBlur
          luminanceThreshold={threshold}
          luminanceSmoothing={0.2}
          intensity={bloom * glow}
          radius={city ? 0.5 : 0.72}
        />
      )}
      <DrunkPost room={room} />
      {natural && <AutoExposure />}
      <ToneMapping
        mode={natural ? ToneMappingMode.NEUTRAL : ToneMappingMode.AGX}
      />
      {natural && <ColorGrading />}
      {post && film && <FilmGrainAndLens />}
      {/* the film pass carries its own grain, so the city's plain grain waits for it to be off */}
      {post && city && !film && <Noise premultiply opacity={0.035} />}
      {post && !natural && <Vignette offset={0.28} darkness={0.72} />}
      {needsDepth && <SMAA />}
    </EffectComposer>
  );
}
