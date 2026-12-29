// Test helper: runs a material's `onBeforeCompile` patch over one of three's
// own shader templates and returns the patched sources and uniforms, so tests
// can check what a shader patch injected without a WebGL renderer.
import type * as THREE from "three";

/** What a patch may read and rewrite: the sources and the uniform record. */
export type TestShader = {
  uniforms: Record<string, { value: unknown }>;
  vertexShader: string;
  fragmentShader: string;
};

/** Compiles `material`'s patch over `template` (e.g. `THREE.ShaderLib.standard`). */
export function compileShader(
  material: THREE.Material,
  template: { vertexShader: string; fragmentShader: string },
): TestShader {
  const shader: TestShader = {
    uniforms: {},
    vertexShader: template.vertexShader,
    fragmentShader: template.fragmentShader,
  };
  // the patches never touch the renderer, so `undefined` stands in for it
  Reflect.apply(material.onBeforeCompile, material, [shader, undefined]);
  return shader;
}
