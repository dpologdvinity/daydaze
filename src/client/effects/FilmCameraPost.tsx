// Subtle film-camera and sun-shaft post effects for Realistic mode: god rays,
// player-focused depth of field, a driving radial blur, and film grain with lens
// dirt. Each export is a component mounted inside the composer in
// `../world/Effects.tsx`, which decides by quality tier and settings which run.
// cspell:words bokeh
import { useFrame } from "@react-three/fiber";
import { DepthOfField, GodRays } from "@react-three/postprocessing";
import {
  BlendFunction,
  Effect,
  EffectAttribute,
  type DepthOfFieldEffect,
  type GodRaysEffect,
} from "postprocessing";
import { useEffect, useMemo, useRef } from "react";
import { Uniform, Vector3 } from "three";
import {
  createSunShaftsLook,
  drivingBlurStrength,
  sunShaftsLook,
} from "../../game/city/weather/atmosphere.ts";
import { playerSpeed } from "../../game/speedway/session.ts";
import { sunMeshStore, sunShaftsLive } from "../city/sunShaftsState.ts";
import { useReducedMotion } from "../motion.ts";
import { driving } from "../world/driving.ts";
import type { Player } from "../world/PlayerController.tsx";

// Scratch vectors reused every frame by CityGodRays (no per-frame allocation).
const CAM_DIR = new Vector3();
const SUN_DIR = new Vector3();

/** Screen-space crepuscular sun rays occluded by city buildings. Renders nothing
 * until the city publishes its sun mesh; each frame it retunes the ray strength
 * from the live sun, weather and how directly the camera faces the sun. */
export function CityGodRays() {
  const { sunMesh } = sunMeshStore.use();
  const effectRef = useRef<GodRaysEffect>(null);
  const look = useMemo(() => createSunShaftsLook(), []);
  // reused input record for `sunShaftsLook`, filled in place each frame
  const lookParams = useMemo(
    () => ({ sun: 0, golden: 0, rain: 0, storm: false, alignment: 0 }),
    [],
  );

  useFrame(({ camera }) => {
    const effect = effectRef.current;
    if (!effect) return;
    camera.getWorldDirection(CAM_DIR);
    const { sun, golden, rain, storm, sunDirection } = sunShaftsLive;
    SUN_DIR.set(sunDirection[0], sunDirection[1], sunDirection[2]).normalize();
    lookParams.sun = sun;
    lookParams.golden = golden;
    lookParams.rain = rain;
    lookParams.storm = storm;
    lookParams.alignment = CAM_DIR.dot(SUN_DIR);
    sunShaftsLook(lookParams, look);
    const mat = effect.godRaysMaterial;
    mat.exposure = look.exposure;
    mat.weight = look.weight;
    mat.decay = look.decay;
    mat.density = look.density;
  });

  if (!sunMesh) return null;
  return (
    <GodRays
      ref={effectRef}
      sun={sunMesh}
      blendFunction={BlendFunction.SCREEN}
      samples={48}
      density={0.95}
      decay={0.93}
      weight={0.22}
      exposure={0.35}
      clampMax={0.75}
      resolutionScale={0.5}
      blur
    />
  );
}

/** Subtle photographic depth of field keeping the active subject sharp: focus
 * follows the vehicle while driving, else the seated or standing player's
 * chest (1.2 m above her feet). */
export function PlayerDepthOfField({ player }: { player: Player }) {
  const effectRef = useRef<DepthOfFieldEffect>(null);
  const target = useMemo(() => new Vector3(), []);
  // camera near/far last given to the effect, so `mainCamera` is reassigned only when they change
  const lastNear = useRef(-1);
  const lastFar = useRef(-1);

  useFrame(({ camera }) => {
    const effect = effectRef.current;
    if (!effect) return;
    if (camera.near !== lastNear.current || camera.far !== lastFar.current) {
      lastNear.current = camera.near;
      lastFar.current = camera.far;
      effect.mainCamera = camera;
    }
    const focus = driving.focus ?? player.seat?.position ?? player.pos;
    const yOffset = driving.focus ? 0 : 1.2;
    target.set(focus.x, focus.y + yOffset, focus.z);
    effect.target = target;
  });

  return (
    <DepthOfField
      ref={effectRef}
      focusRange={38}
      bokehScale={1.35}
      resolutionScale={0.5}
    />
  );
}

// Radial blur: averages the pixel with six taps pulled toward the screen center,
// stronger toward the edges (the center stays sharp) and scaled by `uBlur`.
const DRIVING_BLUR_SHADER = /* glsl */ `
uniform float uBlur;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
	if (uBlur <= 0.001) {
		outputColor = inputColor;
		return;
	}
	vec2 dir = uv - 0.5;
	float edge = smoothstep(0.14, 0.65, length(dir));
	vec2 stepUv = dir * (uBlur * 0.022 * edge);
	vec3 acc = inputColor.rgb;
	for (int i = 1; i <= 6; i++) {
		acc += texture2D(inputBuffer, clamp(uv - stepUv * float(i) * 0.16, 0.001, 0.999)).rgb;
	}
	outputColor = vec4(acc / 7.0, inputColor.a);
}
`;

/** The radial blur effect; `uBlur` is the 0..1 strength from `drivingBlurStrength`. A convolution (samples neighbors), so it takes its own pass. */
class DrivingBlurEffectImpl extends Effect {
  readonly uBlur: Uniform<number>;

  constructor() {
    const uBlur = new Uniform(0);
    super("DrivingBlurEffect", DRIVING_BLUR_SHADER, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, Uniform>([["uBlur", uBlur]]),
    });
    this.uBlur = uBlur;
  }
}

/** Peripheral radial blur proportional to driving speed (zero when on foot). */
export function DrivingMotionBlur() {
  const reduced = useReducedMotion();
  const effect = useMemo(() => new DrivingBlurEffectImpl(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  useFrame(() => {
    const speed = driving.session ? playerSpeed(driving.session) : 0;
    effect.uBlur.value = reduced ? 0 : drivingBlurStrength(speed);
  });
  return <primitive object={effect} />;
}

// Film grain (re-rolled 24 times a second, frozen when `uMotion` is 0) and faint
// lens dirt that shows only on bright pixels. Both are a few percent of the image.
const FILM_SHADER = /* glsl */ `
uniform float uTime;
uniform float uMotion;

float filmHash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float dirtNoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(filmHash(i), filmHash(i + vec2(1.0, 0.0)), f.x),
		mix(filmHash(i + vec2(0.0, 1.0)), filmHash(i + vec2(1.0, 1.0)), f.x),
		f.y
	);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
	vec3 c = inputColor.rgb;
	float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));

	// Subtle organic film grain weighted toward mid tones.
	float t = mod(floor(uTime * 24.0), 1024.0) * 0.137 * uMotion;
	float grain = filmHash(uv * 960.0 + vec2(t, t * 1.7)) - 0.5;
	float midWeight = smoothstep(0.02, 0.2, lum) * (1.0 - smoothstep(0.65, 1.0, lum) * 0.6);
	c += grain * 0.026 * midWeight;

	// Soft lens dirt: multi-scale smudges revealed gently by bright highlights.
	float d1 = dirtNoise(uv * vec2(7.0, 4.5) + vec2(1.3, 2.7));
	float d2 = dirtNoise(uv * vec2(21.0, 14.0) + vec2(5.1, 8.4));
	float smudge = smoothstep(0.56, 0.92, d1 * 0.65 + d2 * 0.35);
	float highlight = smoothstep(0.62, 1.0, lum);
	float edgeBias = smoothstep(0.08, 0.65, length(uv - 0.5));
	c += vec3(1.0, 0.95, 0.88) * smudge * highlight * (0.018 + 0.03 * edgeBias);

	outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}
`;

/** The grain and lens-dirt effect; `uTime` is the clock, `uMotion` 0 under reduced motion. */
class FilmEffectImpl extends Effect {
  readonly uTime: Uniform<number>;
  readonly uMotion: Uniform<number>;

  constructor() {
    const uTime = new Uniform(0);
    const uMotion = new Uniform(1);
    super("FilmEffect", FILM_SHADER, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform>([
        ["uTime", uTime],
        ["uMotion", uMotion],
      ]),
    });
    this.uTime = uTime;
    this.uMotion = uMotion;
  }
}

/** Subtle film grain and highlight-triggered lens dirt for Realistic mode. */
export function FilmGrainAndLens() {
  const reduced = useReducedMotion();
  const effect = useMemo(() => new FilmEffectImpl(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  useFrame(({ clock }) => {
    effect.uTime.value = clock.elapsedTime;
    effect.uMotion.value = reduced ? 0 : 1;
  });
  return <primitive object={effect} />;
}
