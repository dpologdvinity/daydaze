// Subtle per-hour color grade for the Realistic (Neutral tone-mapped) look.
// Mounted by `../world/Effects.tsx` right after ToneMapping, only when that look
// is on. It merges into the composer's single effect pass (no extra render
// pass), so shadows, mid tones and highlights are graded in display-referred
// 0..1 space. The per-hour numbers come from `useColorGrade` in
// `../city/weather/daylight.ts`.
import { BlendFunction, Effect } from "postprocessing";
import { useEffect, useMemo } from "react";
import { Uniform, Vector3 } from "three";
import { useColorGrade } from "../city/weather/daylight.ts";

/** Splits the picture by luminance into shadow, mid and highlight weights (they
 * overlap in the middle), multiplies each band by its tint,
 * then scales saturation around the graded luminance. */
const SHADER = /* glsl */ `
uniform vec3 shadows;
uniform vec3 mids;
uniform vec3 highlights;
uniform float saturation;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
	vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
	float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
	float wShadow = 1.0 - smoothstep(0.0, 0.55, lum);
	float wHighlight = smoothstep(0.45, 1.0, lum);
	float wMid = max(0.0, 1.0 - wShadow - wHighlight);
	c *= shadows * wShadow + mids * wMid + highlights * wHighlight;
	float gradedLum = dot(c, vec3(0.2126, 0.7152, 0.0722));
	c = mix(vec3(gradedLum), c, saturation);
	outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}
`;

/** The postprocessing effect; `params` are its live uniforms (all neutral at 1). */
class ColorGradingEffect extends Effect {
  readonly params: {
    shadows: Uniform<Vector3>;
    mids: Uniform<Vector3>;
    highlights: Uniform<Vector3>;
    saturation: Uniform<number>;
  };

  constructor() {
    const uniforms = {
      shadows: new Uniform(new Vector3(1, 1, 1)),
      mids: new Uniform(new Vector3(1, 1, 1)),
      highlights: new Uniform(new Vector3(1, 1, 1)),
      saturation: new Uniform(1),
    };
    super("ColorGradingEffect", SHADER, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform>(Object.entries(uniforms)),
    });
    this.params = uniforms;
  }
}

/** Per-hour color grading pass for the Realistic look. */
export function ColorGrading() {
  const grade = useColorGrade();
  const effect = useMemo(() => new ColorGradingEffect(), []);
  useEffect(() => () => effect.dispose(), [effect]);
  useEffect(() => {
    effect.params.shadows.value.set(...grade.shadows);
    effect.params.mids.value.set(...grade.mids);
    effect.params.highlights.value.set(...grade.highlights);
    effect.params.saturation.value = grade.saturation;
  }, [effect, grade]);
  return <primitive object={effect} />;
}
