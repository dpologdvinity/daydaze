// The city's canvas awnings: one small sloped shape (a sheet, a short valance
// and two side panels) baked once per awning, and the lit cloth material that
// stripes and weaves it in the shader, so every awning costs no extra draw.
// Used by the instanced plan meshes (../meshes.ts) and RealBuildings.tsx; the
// per-instance `aOrigin` attribute (the awning's hang point, hashed to decide
// stripes) is added by the instancing code that bakes the shapes.
import * as THREE from "three";

/** Awning slope: the front edge hangs this far below the wall edge, per meter out. */
const SLOPE = Math.tan((25 * Math.PI) / 180);
/** The valance below the front edge, per meter of depth (0.25 m at 1.4 m out). */
const VALANCE = 0.18;
/** Slope length per meter out, so the cloth's coordinates run in real meters. */
const RUN = 1 / Math.cos((25 * Math.PI) / 180);

/**
 * Unit awning: x spans -0.5..0.5 across, z runs 0 (wall) to 1 (front), and the
 * sheet drops `SLOPE` by the front, the valance a further `VALANCE`. Place it
 * with sx = width and sy = sz = depth, its origin at the wall edge's middle.
 * `userData.metricUv` makes bakeShapes scale uv to meters: u across, v down
 * the slope and then the valance.
 */
export function awningGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const v3 = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);
  // a quad from four corners (counterclockwise seen from its front) and their uvs
  const quad = (
    c: readonly (readonly number[])[],
    t: readonly (readonly number[])[],
  ) => {
    const n = v3(c[1])
      .sub(v3(c[0]))
      .cross(v3(c[2]).sub(v3(c[0])))
      .normalize();
    const base = pos.length / 3;
    c.forEach((p, i) => {
      pos.push(p[0], p[1], p[2]);
      nor.push(n.x, n.y, n.z);
      uv.push(t[i][0], t[i][1]);
    });
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const f = -SLOPE; // y of the front edge
  const b = f - VALANCE; // y of the valance's hem
  // the sloped sheet
  quad(
    [
      [-0.5, 0, 0],
      [-0.5, f, 1],
      [0.5, f, 1],
      [0.5, 0, 0],
    ],
    [
      [-0.5, 0],
      [-0.5, RUN],
      [0.5, RUN],
      [0.5, 0],
    ],
  );
  // the valance hanging from its front edge
  quad(
    [
      [-0.5, f, 1],
      [-0.5, b, 1],
      [0.5, b, 1],
      [0.5, f, 1],
    ],
    [
      [-0.5, RUN],
      [-0.5, RUN + VALANCE],
      [0.5, RUN + VALANCE],
      [0.5, RUN],
    ],
  );
  // the two side panels (trapezoids, wall edge to hem), closing the frame
  for (const s of [1, -1]) {
    const x = 0.5 * s;
    const side: number[][] = [
      [x, 0, 0],
      [x, f, 1],
      [x, b, 1],
      [x, b, 0],
    ];
    const t: number[][] = [
      [x, 0],
      [x, RUN],
      [x, RUN + VALANCE],
      [x, RUN + VALANCE],
    ];
    if (s > 0) quad(side, t);
    else quad([...side].reverse(), [...t].reverse());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.userData.metricUv = true;
  return g;
}

/** A 16 px plain-weave height map: warp and weft threads taking turns over. */
function weaveTexture(): THREE.DataTexture {
  const size = 16;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const warpOver = ((x >> 2) + (y >> 2)) % 2 === 0;
      // each thread is a rounded ridge across its own width
      const along = warpOver ? (x % 4) + 0.5 : (y % 4) + 0.5;
      const h = 150 + 105 * Math.sin((Math.PI * along) / 4);
      const k = (y * size + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = warpOver ? h : h - 60;
      data[k + 3] = 255;
    }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  // one tile is 4 cm of cloth: uv is in meters
  t.repeat.set(25, 25);
  t.needsUpdate = true;
  return t;
}

/** Stripe width in meters. */
const STRIPE = 0.25;
/** GLSL color the stripes alternate with (cream). */
const CREAM = "vec3(0.93, 0.87, 0.74)";

/** Glow that keeps the cloth readable after dark, set by `awningNight`. */
const night = { value: 0 };

/** Awning cloth glows a little at night (a lit shop window behind it); 1 is full night. */
export function awningNight(amount: number): void {
  night.value = amount;
}

/**
 * Lit canvas: the instance color is the awning's color, and about two in three
 * awnings (picked by where they hang) alternate it with cream stripes running
 * front to back. A fine weave bump catches the sun up close. Double sided, so
 * the underside shows from the street.
 */
export function awningMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    roughness: 0.92,
    side: THREE.DoubleSide,
    bumpMap: weaveTexture(),
    bumpScale: 4,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uAwningNight = night;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute vec3 aOrigin;\nvarying float vAwU;\nvarying float vAwStriped;\nvarying float vAwUpright;\nvoid main() {",
      )
      .replace(
        "#include <begin_vertex>",
        [
          "#include <begin_vertex>",
          "vAwU = uv.x;",
          // the valance and side panels hang upright, a shade darker
          "vAwUpright = step(abs(normal.y), 0.2);",
          "vAwStriped = step(fract(sin(dot(aOrigin.xz, vec2(12.9898, 78.233))) * 43758.5453), 0.65);",
        ].join("\n"),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform float uAwningNight;\nvarying float vAwU;\nvarying float vAwStriped;\nvarying float vAwUpright;\nvoid main() {",
      )
      .replace(
        "#include <color_fragment>",
        [
          "#include <color_fragment>",
          `float awU = vAwU / ${STRIPE.toFixed(2)};`,
          "float awTri = abs(fract(awU * 0.5) * 2.0 - 1.0);",
          "float awFw = fwidth(awU) * 0.5;",
          "float awCream = smoothstep(0.5 - awFw, 0.5 + awFw, awTri) * vAwStriped;",
          `diffuseColor.rgb = mix(diffuseColor.rgb, ${CREAM}, awCream);`,
          // the weave also dims and brightens the cloth a little (mean 1)
          "diffuseColor.rgb *= 0.72 + 0.4 * texture2D(bumpMap, vBumpMapUv).x;",
          "diffuseColor.rgb *= 1.0 - 0.1 * vAwUpright;",
        ].join("\n"),
      )
      .replace(
        "#include <emissivemap_fragment>",
        [
          "#include <emissivemap_fragment>",
          "totalEmissiveRadiance += diffuseColor.rgb * uAwningNight * 0.4;",
        ].join("\n"),
      );
  };
  m.vertexColors = true;
  m.customProgramCacheKey = () => "awning";
  return m;
}
