// Adaptive eye exposure for the Realistic tier: averages scene luminance
// on the GPU, eases a 1x1 adapted luminance over time, and scales linear color
// before Neutral tone mapping. Mounted by Effects.tsx when the natural look is
// on, ahead of the ToneMapping pass. Luminance goes 64x64 -> 16 -> 4 -> 1 in
// half-float render targets, so the per-frame cost is a few tiny passes.
import { Effect } from "postprocessing";
import { useEffect, useState } from "react";
import {
  HalfFloatType,
  LinearFilter,
  ShaderMaterial,
  Uniform,
  Vector2,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from "three";
import { FullScreenQuad } from "three-stdlib";
import { EXPOSURE_DEFAULTS } from "../../game/core/exposure.ts";

/** Shared vertex shader for the full-screen luminance passes. */
const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Initial pass: converts linear RGB to perceptual luminance and averages 4
// bilinear taps across the input buffer into a 64x64 target.
const LUM_MATERIAL = (texelSize: Uniform<Vector2>) =>
  new ShaderMaterial({
    uniforms: {
      source: new Uniform<Texture | null>(null),
      texelSize,
    },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D source;
      uniform vec2 texelSize;
      varying vec2 vUv;
      const vec3 WEIGHTS = vec3(0.2126, 0.7152, 0.0722);
      void main() {
        vec3 c = (
          texture2D(source, vUv + vec2(-texelSize.x, -texelSize.y)).rgb +
          texture2D(source, vUv + vec2( texelSize.x, -texelSize.y)).rgb +
          texture2D(source, vUv + vec2(-texelSize.x,  texelSize.y)).rgb +
          texture2D(source, vUv + vec2( texelSize.x,  texelSize.y)).rgb
        ) * 0.25;
        float lum = clamp(dot(c, WEIGHTS), 0.0, 1000.0);
        gl_FragColor = vec4(lum, lum, lum, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });

// Downsample pass: 4 bilinear taps (each averaging 4 texels) reduce a 4x4 block
// per output texel (64 -> 16 -> 4 -> 1).
const DOWNSAMPLE_MATERIAL = (texelSize: Uniform<Vector2>) =>
  new ShaderMaterial({
    uniforms: {
      source: new Uniform<Texture | null>(null),
      texelSize,
    },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D source;
      uniform vec2 texelSize;
      varying vec2 vUv;
      void main() {
        float lum = (
          texture2D(source, vUv + vec2(-texelSize.x, -texelSize.y)).r +
          texture2D(source, vUv + vec2( texelSize.x, -texelSize.y)).r +
          texture2D(source, vUv + vec2(-texelSize.x,  texelSize.y)).r +
          texture2D(source, vUv + vec2( texelSize.x,  texelSize.y)).r
        ) * 0.25;
        gl_FragColor = vec4(lum, lum, lum, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });

// Adaptation pass: moves the 1x1 adapted luminance toward the scene's current
// average by `1 - exp(-speed * dt)` (speeds in 1/s, faster brightening than
// darkening or the reverse per EXPOSURE_DEFAULTS); `snap` jumps straight to the
// current value on the first frame. A NaN or out-of-range reading is ignored.
const ADAPT_MATERIAL = () =>
  new ShaderMaterial({
    uniforms: {
      currentLum: new Uniform<Texture | null>(null),
      prevAdapted: new Uniform<Texture | null>(null),
      dt: new Uniform(0),
      speedUp: new Uniform(EXPOSURE_DEFAULTS.speedUp),
      speedDown: new Uniform(EXPOSURE_DEFAULTS.speedDown),
      snap: new Uniform(1),
    },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D currentLum;
      uniform sampler2D prevAdapted;
      uniform float dt;
      uniform float speedUp;
      uniform float speedDown;
      uniform float snap;
      void main() {
        float cur = texture2D(currentLum, vec2(0.5)).r;
        float prev = texture2D(prevAdapted, vec2(0.5)).r;
        if (!(cur >= 0.0 && cur <= 1000.0)) cur = prev;
        float speed = cur > prev ? speedUp : speedDown;
        float alpha = snap > 0.5 ? 1.0 : (1.0 - exp(-speed * max(dt, 0.0)));
        float next = mix(prev, cur, alpha);
        gl_FragColor = vec4(next, next, next, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });

// The effect itself: scales linear color by key / adapted luminance, clamped
// to [minExp, maxExp] so a black or blown-out frame cannot run away.
const EXPOSURE_SHADER = /* glsl */ `
uniform sampler2D adaptedLum;
uniform float keyValue;
uniform float minLum;
uniform float minExp;
uniform float maxExp;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float lum = texture2D(adaptedLum, vec2(0.5)).r;
  float exposure = clamp(keyValue / max(lum, minLum), minExp, maxExp);
  outputColor = vec4(inputColor.rgb * exposure, inputColor.a);
}
`;

/** A small `size` x `size` half-float target with no depth, mipmaps or MSAA. */
function makeTarget(size: number): WebGLRenderTarget {
  return new WebGLRenderTarget(size, size, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  });
}

/**
 * The postprocessing Effect. `adapted` holds two 1x1 targets used ping-pong:
 * each update reads last frame's value and writes the next, then swaps.
 * `stale` is true until the first update, so the first frame snaps.
 */
class AutoExposureEffect extends Effect {
  private readonly lum64 = makeTarget(64);
  private readonly lum16 = makeTarget(16);
  private readonly lum4 = makeTarget(4);
  private readonly lum1 = makeTarget(1);
  private readonly adapted: readonly [WebGLRenderTarget, WebGLRenderTarget] = [
    makeTarget(1),
    makeTarget(1),
  ];
  private adaptedIndex: 0 | 1 = 0;

  private readonly lumTexel = new Uniform(new Vector2(1 / 64, 1 / 64));
  private readonly downTexel = new Uniform(new Vector2(1 / 64, 1 / 64));
  private readonly lumMat = LUM_MATERIAL(this.lumTexel);
  private readonly downMat = DOWNSAMPLE_MATERIAL(this.downTexel);
  private readonly adaptMat = ADAPT_MATERIAL();

  private readonly lumQuad = new FullScreenQuad(this.lumMat);
  private readonly downQuad = new FullScreenQuad(this.downMat);
  private readonly adaptQuad = new FullScreenQuad(this.adaptMat);

  private readonly adaptedLumUniform: Uniform<Texture | null>;
  private stale = true;

  constructor() {
    const uniforms = {
      adaptedLum: new Uniform<Texture | null>(null),
      keyValue: new Uniform(EXPOSURE_DEFAULTS.key),
      minLum: new Uniform(EXPOSURE_DEFAULTS.minLuminance),
      minExp: new Uniform(EXPOSURE_DEFAULTS.minExposure),
      maxExp: new Uniform(EXPOSURE_DEFAULTS.maxExposure),
    };
    super("AutoExposureEffect", EXPOSURE_SHADER, {
      uniforms: new Map(Object.entries(uniforms)),
    });
    this.adaptedLumUniform = uniforms.adaptedLum;
  }

  /** Runs before the effect draws each frame: measures, downsamples and adapts. */
  override update(
    renderer: WebGLRenderer,
    inputBuffer: WebGLRenderTarget,
    deltaTime: number,
  ): void {
    const was = renderer.getRenderTarget();

    // 1. Input buffer -> 64x64 luminance
    this.lumMat.uniforms.source.value = inputBuffer.texture;
    const invW = inputBuffer.width > 0 ? 1 / inputBuffer.width : 1 / 1280;
    const invH = inputBuffer.height > 0 ? 1 / inputBuffer.height : 1 / 720;
    this.lumTexel.value.set(invW, invH);
    renderer.setRenderTarget(this.lum64);
    this.lumQuad.render(renderer);

    // 2. 64 -> 16 -> 4 -> 1 downsample chain
    this.downsample(renderer, this.lum64, this.lum16, 64);
    this.downsample(renderer, this.lum16, this.lum4, 16);
    this.downsample(renderer, this.lum4, this.lum1, 4);

    // 3. Ease adapted luminance over time (snap on first frame)
    const read = this.adapted[this.adaptedIndex];
    const nextIndex: 0 | 1 = this.adaptedIndex === 0 ? 1 : 0;
    const write = this.adapted[nextIndex];
    const u = this.adaptMat.uniforms;
    u.currentLum.value = this.lum1.texture;
    u.prevAdapted.value = read.texture;
    u.dt.value = Number.isFinite(deltaTime) && deltaTime > 0 ? deltaTime : 0;
    u.snap.value = this.stale ? 1 : 0;
    renderer.setRenderTarget(write);
    this.adaptQuad.render(renderer);

    renderer.setRenderTarget(was);
    this.stale = false;
    this.adaptedIndex = nextIndex;
    this.adaptedLumUniform.value = write.texture;
  }

  /** Reduces `src` (srcSize squared) into `dst` with one 4-tap pass. */
  private downsample(
    renderer: WebGLRenderer,
    src: WebGLRenderTarget,
    dst: WebGLRenderTarget,
    srcSize: number,
  ): void {
    this.downMat.uniforms.source.value = src.texture;
    const step = 1 / srcSize;
    this.downTexel.value.set(step, step);
    renderer.setRenderTarget(dst);
    this.downQuad.render(renderer);
  }

  override dispose(): void {
    this.lum64.dispose();
    this.lum16.dispose();
    this.lum4.dispose();
    this.lum1.dispose();
    for (const t of this.adapted) t.dispose();
    this.lumQuad.dispose();
    this.downQuad.dispose();
    this.adaptQuad.dispose();
    this.lumMat.dispose();
    this.downMat.dispose();
    this.adaptMat.dispose();
    super.dispose();
  }
}

/**
 * Adaptive exposure pass for the natural look, placed before ToneMapping. The
 * effect is created after mount (it needs GPU targets) and disposed on unmount.
 */
export function AutoExposure() {
  const [effect, setEffect] = useState<AutoExposureEffect | null>(null);
  useEffect(() => {
    const fx = new AutoExposureEffect();
    setEffect(fx);
    return () => {
      fx.dispose();
      setEffect(null);
    };
  }, []);
  return effect ? <primitive object={effect} /> : null;
}
