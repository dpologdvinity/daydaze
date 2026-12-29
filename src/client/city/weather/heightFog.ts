// Upgrades Three.js exponential fog (used only by CityScene) to ground-hugging
// height fog with daytime bluish aerial perspective on distant buildings.
// Rooms use linear THREE.Fog: the patched chunks keep that branch as it was, so
// they look the same. The patch is global (it rewrites Three.js's shared shader
// chunks), so it must run before any material that uses fog compiles.
import * as THREE from "three";

// Guards the one-time global patch of Three.js's shader chunks.
let installed = false;

/**
 * Patches Three.js's built-in fog shader chunks once so any material rendered
 * with `THREE.FogExp2` gets analytical exponential height fog and daytime
 * Rayleigh-like aerial perspective without extra draw calls.
 */
export function installHeightFog(): void {
  if (installed) return;
  installed = true;

  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  #ifdef FOG_EXP2
    varying vec3 vFogWorldPos;
  #endif
#endif
`;

  THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  #ifdef FOG_EXP2
    vFogWorldPos = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
  #endif
#endif
`;

  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
    varying vec3 vFogWorldPos;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;

  THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    vec3 fogRay = vFogWorldPos - cameraPosition;
    float fogDist = length(fogRay);
    // no fog within 18 m of the camera, so nearby things stay crisp
    float d = max(0.0, fogDist - 18.0);
    float camY = max(cameraPosition.y, 0.0);
    float fragY = max(vFogWorldPos.y, 0.0);
    float dY = fragY - camY;
    // density falls off exponentially with height (per meter); avgH is the
    // mean density along the ray, so looking up through thin air is clearer
    const float hFalloff = 0.045;
    float avgH = exp(-camY * hFalloff);
    if (abs(dY) > 0.01) {
      avgH *= (1.0 - exp(-dY * hFalloff)) / (dY * hFalloff);
    }
    float heightScale = mix(0.66, 1.32, clamp(avgH, 0.0, 1.0));
    float opticalDepth = d * fogDensity * heightScale;
    float fogFactor = 1.0 - exp(-opticalDepth * opticalDepth);
    float dayLum = smoothstep(0.05, 0.45, dot(fogColor, vec3(0.2126, 0.7152, 0.0722)));
    vec3 aerialBlue = mix(fogColor, vec3(0.46, 0.68, 0.96), 0.35);
    // daytime only: far surfaces (55 m to 260 m) drift toward sky blue
    float aerialMix = dayLum * smoothstep(55.0, 260.0, fogDist) * 0.42 * (1.0 - fogFactor);
    vec3 atmosColor = mix(fogColor, aerialBlue, aerialMix);
    float totalFog = clamp(fogFactor + aerialMix, 0.0, 1.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, atmosColor, totalFog);
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #endif
#endif
`;
}
