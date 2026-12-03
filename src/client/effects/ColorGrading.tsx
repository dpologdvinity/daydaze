// Subtle per-hour color grade for the Realistic (Neutral tone-mapped) look.
// Runs in the post chunk after ToneMapping so shadows, midtones, and
// highlights are graded in display-referred 0..1 space without extra passes.
import { Effect } from "postprocessing";
import { useEffect, useMemo } from "react";
import { Uniform, Vector3 } from "three";
import { useColorGrade } from "../city/daylight.ts";

const SHADER = /* glsl */ `
uniform vec3 shadows;
uniform vec3 midtones;
uniform vec3 highlights;
uniform float saturation;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
	vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
	float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
	float wShadow = 1.0 - smoothstep(0.0, 0.55, luma);
	float wHighlight = smoothstep(0.45, 1.0, luma);
	float wMid = max(0.0, 1.0 - wShadow - wHighlight);
	c *= shadows * wShadow + midtones * wMid + highlights * wHighlight;
	float gradedLuma = dot(c, vec3(0.2126, 0.7152, 0.0722));
	c = mix(vec3(gradedLuma), c, saturation);
	outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}
`;

class ColorGradingEffect extends Effect {
  readonly params: {
    shadows: Uniform<Vector3>;
    midtones: Uniform<Vector3>;
    highlights: Uniform<Vector3>;
    saturation: Uniform<number>;
  };

  constructor() {
    const uniforms = {
      shadows: new Uniform(new Vector3(1, 1, 1)),
      midtones: new Uniform(new Vector3(1, 1, 1)),
      highlights: new Uniform(new Vector3(1, 1, 1)),
      saturation: new Uniform(1),
    };
    super("ColorGradingEffect", SHADER, {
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
    effect.params.midtones.value.set(...grade.midtones);
    effect.params.highlights.value.set(...grade.highlights);
    effect.params.saturation.value = grade.saturation;
  }, [effect, grade]);
  return <primitive object={effect} />;
}
