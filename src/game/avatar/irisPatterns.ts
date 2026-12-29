// The iris patterns a face can wear: the painted iris (the default, drawn by
// paintIris in src/client/avatar/human/faceCanvas.ts) and MakeHuman eye
// textures resampled into our eyeball layout by scripts/assets/mh-irises.mjs
// (files in public/models/doll/textures/iris/<id>.webp). Pure data and pixel
// math with no React or three.js; the face code carries the choice (look.ts).

/** Painted first: index 0 is the look every saved face already has. The rest
 * keep their order forever, because the face code stores the index. `credit` is
 * the texture's author (docs/assets.md and src/game/core/credits.ts). The
 * painted iris has no texture file, so its picker tile is text only. */
export const IRIS_PATTERNS = [
  { id: "painted", label: "Painted", credit: "Daydaze", thumbnail: false },
  {
    id: "brown",
    label: "Brown",
    credit: "MakeHuman Community (system assets)",
  },
  {
    id: "brownlight",
    label: "Light brown",
    credit: "MakeHuman Community (system assets)",
  },
  {
    id: "bluegreen",
    label: "Blue-green",
    credit: "MakeHuman Community (system assets)",
  },
  { id: "blue", label: "Blue", credit: "MakeHuman Community (system assets)" },
  {
    id: "deepblue",
    label: "Deep blue",
    credit: "MakeHuman Community (system assets)",
  },
  {
    id: "green",
    label: "Green",
    credit: "MakeHuman Community (system assets)",
  },
  { id: "grey", label: "Grey", credit: "MakeHuman Community (system assets)" },
  { id: "ice", label: "Ice", credit: "MakeHuman Community (system assets)" },
  {
    id: "lightblue",
    label: "Light blue",
    credit: "MakeHuman Community (system assets)",
  },
  { id: "bobby-03-diffuse-amber-eyes", label: "Amber", credit: "bobby_03" },
  { id: "bobby-03-diffuse-blue-eyes", label: "Clear blue", credit: "bobby_03" },
  { id: "bobby-03-diffuse-grey-eyes", label: "Steel grey", credit: "bobby_03" },
  { id: "bobby-03-diffuse-hazel-eyes", label: "Hazel", credit: "bobby_03" },
  {
    id: "bobby-03-diffuse-sea-breeze-eyes",
    label: "Sea breeze",
    credit: "bobby_03",
  },
  { id: "mindfront-brown-eye-02", label: "Dark brown", credit: "Mindfront" },
  { id: "nyloseth-sapphire-blue-eyes", label: "Sapphire", credit: "Nyloseth" },
  {
    id: "spamrakuen-sr-anime-eyes-navy",
    label: "Anime navy",
    credit: "spamrakuen",
  },
  {
    id: "spamrakuen-sr-anime-maid-san-blue-eyes",
    label: "Anime blue",
    credit: "spamrakuen",
  },
  {
    id: "spamrakuen-sr-anime-maid-san-red-eyes",
    label: "Anime red",
    credit: "spamrakuen",
  },
  { id: "wojackowl-blue-eyes-toon", label: "Toon blue", credit: "WojackOWL" },
  { id: "wojackowl-brown-eyes-toon", label: "Toon brown", credit: "WojackOWL" },
  { id: "wojackowl-green-eyes-toon", label: "Toon green", credit: "WojackOWL" },
  {
    id: "callharvey3d-harvey-eye1",
    label: "Soft hazel",
    credit: "callharvey3d",
  },
  {
    id: "callharvey3d-harvey-eye2",
    label: "Soft blue",
    credit: "callharvey3d",
  },
  { id: "culturalibre-snake-eyes", label: "Snake", credit: "culturalibre" },
  { id: "culturalibre-target-eyes", label: "Target", credit: "culturalibre" },
  { id: "elvs-anime-eye-1", label: "Cartoon anime", credit: "Elvaerwyn" },
  { id: "elvs-bads-hippy-cat-eye", label: "Hippy cat", credit: "Elvaerwyn" },
  { id: "elvs-bionic-eye-red", label: "Bionic red", credit: "Elvaerwyn" },
  { id: "elvs-blurple-eye", label: "Blurple", credit: "Elvaerwyn" },
  {
    id: "elvs-catyellow-rainbow-eye",
    label: "Cat yellow rainbow",
    credit: "Elvaerwyn",
  },
  { id: "elvs-devilian-eye1", label: "Devilian", credit: "Elvaerwyn" },
  { id: "elvs-earth-moon-eyes", label: "Earth and moon", credit: "Elvaerwyn" },
  { id: "elvs-fruitcake-eyes", label: "Fruitcake", credit: "Elvaerwyn" },
  {
    id: "elvs-fushia-rainbow-eye",
    label: "Fuchsia rainbow",
    credit: "Elvaerwyn",
  },
  {
    id: "elvs-midnight-rainbow-eyes",
    label: "Midnight rainbow",
    credit: "Elvaerwyn",
  },
  { id: "elvs-rainbow-hueshift-eyes", label: "Rainbow", credit: "Elvaerwyn" },
  { id: "elvs-santa-helpers-eyes", label: "Holiday", credit: "Elvaerwyn" },
  {
    id: "elvs-saphire-rainbow-eyes",
    label: "Sapphire rainbow",
    credit: "Elvaerwyn",
  },
  { id: "elvs-sunspot-eyes", label: "Sunspot", credit: "Elvaerwyn" },
  { id: "elvs-zfashion-eye1", label: "Z fashion", credit: "Elvaerwyn" },
  { id: "mtknife-violet-eyes", label: "Violet", credit: "MTKnife" },
] as const;

/** One of IRIS_PATTERNS' ids. */
export type IrisPattern = (typeof IRIS_PATTERNS)[number]["id"];

/** The eye color a pattern's own look is shown in: choosing it leaves the
 * texture untouched. */
export const IRIS_NATURAL_COLOR = "#6b3f22";

/** How far a textured iris moves toward the chosen eye color: 0 keeps the
 * texture's own colors, 1 repaints it fully in the chosen color. */
export const IRIS_TINT = 0.7;

/** The per-channel gain floor; the gain is limited so a swatch never blows
 * out or blacks out an iris. */
const GAIN_MIN = 0.35;
/** See GAIN_MIN: the ceiling on the same per-channel multiplier. */
const GAIN_MAX = 2.5;

/**
 * Tints a textured iris toward an eye color, in place. `rgba` is the square
 * texture's pixels (4 bytes each, `size` wide), the iris a disc of radius
 * `irisR` (a fraction of `size`) around the center and the pupil a disc of
 * radius `pupilR` the tint skips. The rule: take the mean color of the iris
 * ring between 1.4 pupils and 0.95 irises (the visible iris without the pupil
 * or the dark limbal rim), the per-channel gain `color / mean` that would turn
 * that mean into the chosen color, ease it toward 1 by IRIS_TINT, clamp it,
 * and multiply every iris pixel by it. The chosen swatch then reads as the
 * iris color while fibers, flecks and shading keep the texture's own look, and
 * the natural color (IRIS_NATURAL_COLOR) leaves the texture as shipped. The
 * sclera outside `irisR` is never touched.
 */
export function tintIris(
  rgba: Uint8ClampedArray,
  size: number,
  color: readonly [number, number, number],
  irisR: number,
  pupilR: number,
): void {
  const half = size / 2;
  const inner = pupilR * 1.4 * size;
  const rim = irisR * 0.95 * size;
  const edge = irisR * size;
  const sum = [0, 0, 0];
  let n = 0;
  // a first pass for the ring's mean, a second to apply the gain
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - half, y + 0.5 - half);
      if (d < inner || d > rim) continue;
      const i = (y * size + x) * 4;
      sum[0] += rgba[i];
      sum[1] += rgba[i + 1];
      sum[2] += rgba[i + 2];
      n++;
    }
  if (n === 0) return;
  const gain = sum.map((s, c) => {
    const mean = Math.max(1, s / n);
    const full = Math.min(GAIN_MAX, Math.max(GAIN_MIN, color[c] / mean));
    return 1 + (full - 1) * IRIS_TINT;
  });
  // the pupil keeps the texture's own dark, whatever the chosen color
  const pupil = pupilR * size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - half, y + 0.5 - half);
      if (d > edge || d < pupil) continue;
      const i = (y * size + x) * 4;
      rgba[i] *= gain[0];
      rgba[i + 1] *= gain[1];
      rgba[i + 2] *= gain[2];
    }
}
