// Shared building blocks for the real nightlife interiors (The Velvet Room,
// The Violet Hour, Pulse, La Noche): lit fixtures that carry the light the
// room's few real lights cannot (sconces, pendants, candles, LED strips,
// light pools, haze cones, par cans, moving heads, truss), bar glassware, and
// painted boards. Everything is added to a `Kit` (`../shops/food/real/kit.ts`)
// from the food rooms, so a room still merges to a handful of draw calls.
// Fixtures face down where they hang from a ceiling, so they vanish when the
// room is seen from above. All positions are room-space meters ([x, y, z], y
// up; +z is south and -z north), yaws are radians about +y, and every "glow"
// color is pushed past 1.0 (`hdr`) so the bloom pass lights it. The helpers
// only draw: none adds a real light.

import * as THREE from "three";
import { canvasTex, hdr } from "../shared/materials.ts";
import {
  CONE,
  FACE,
  CYL,
  DOWN,
  GLASS,
  HAND,
  Kit,
  PRINT,
  UP,
  sign,
} from "../shops/food/real/kit.ts";

/** A point or size in meters: [x, y, z]. */
export type V3 = readonly [number, number, number];

/** Aged brass, for rails, plates and fittings. */
export const BRASS = "#8f6d35";
/** A tungsten bulb behind a shade, 2200 to 2700 K, pushed past 1.0 for bloom. */
export const BULB = hdr("#ffb15c", 2.4);
/** A candle flame. */
export const FLAME = hdr("#ffc27a", 3.2);
/** Warm LED tape under a shelf. */
export const LED_WARM = hdr("#ff9d4d", 1.8);

/**
 * A wall sconce facing +z in its own frame (the backplate's center at
 * `[x, y, z]`, the arm and shade reaching out along local +z); `yaw` turns it
 * to its wall (see `WALL_YAW`). `shade` is the lit shade's color.
 */
export function sconce(kit: Kit, [x, y, z]: V3, yaw = 0, shade = BULB) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // local (lx, ly, lz) -> room, about the sconce's own origin
  const at = (lx: number, ly: number, lz: number): V3 => [
    x + lx * c + lz * s,
    y + ly,
    z - lx * s + lz * c,
  ];
  kit.box("metal", BRASS, at(0, 0, 0.012), [0.1, 0.2, 0.024], [0, yaw, 0]);
  kit.box("metal", BRASS, at(0, 0.02, 0.07), [0.02, 0.02, 0.1], [0, yaw, 0]);
  // a frosted shade with the lit bulb inside, and a cap
  kit.cyl("glow", shade, at(0, 0.1, 0.13), 0.13, 0.17);
  kit.cyl("metal", BRASS, at(0, 0.2, 0.13), 0.14, 0.02);
}

/**
 * A pendant on a cord from the ceiling at `y`: a dome shade of diameter `d`
 * (opening down, so it is seen from below) and a lit lens under it. `drop` is
 * the length of the cord in meters.
 */
export function pendant(
  kit: Kit,
  [x, y, z]: V3,
  drop: number,
  {
    shade = "#1d1a17",
    d = 0.3,
    glow = BULB,
  }: Partial<{
    shade: THREE.ColorRepresentation;
    d: number;
    glow: THREE.ColorRepresentation;
  }> = {},
) {
  kit.cyl("matte", "#141211", [x, y - drop / 2, z], 0.012, drop);
  kit.piece("metal", CONE, shade, [x, y - drop - 0.07, z], [d, 0.17, d]);
  kit.piece(
    "glow",
    DOWN,
    glow,
    [x, y - drop - 0.145, z],
    [d * 0.8, 1, d * 0.8],
  );
}

/** A votive candle in a glass standing on `y`: the flame is the only light it
 * gives (a glow, not a real light). `glass` colors the wax. */
export function candle(kit: Kit, [x, y, z]: V3, glass = "#c9a46a") {
  kit.mat(GLASS, CYL, [x, y + 0.03, z], [0.06, 0.06, 0.06]);
  kit.cyl("matte", glass, [x, y + 0.012, z], 0.052, 0.024);
  kit.sphere("glow", FLAME, [x, y + 0.062, z], [0.016, 0.03, 0.016]);
}

/** A rocks glass or tumbler standing on `y` (7 cm wide, 9 cm tall), with
 * `liquid` in it (or empty). */
export function tumbler(
  kit: Kit,
  [x, y, z]: V3,
  liquid?: THREE.ColorRepresentation,
) {
  kit.mat(GLASS, CYL, [x, y + 0.045, z], [0.07, 0.09, 0.07]);
  if (liquid) kit.cyl("gloss", liquid, [x, y + 0.025, z], 0.062, 0.05);
}

/** A coupe standing on `y` (about 12.5 cm tall): a foot, a stem and a shallow
 * bowl, with `liquid` in it (or empty). */
export function coupe(
  kit: Kit,
  [x, y, z]: V3,
  liquid?: THREE.ColorRepresentation,
) {
  kit.mat(GLASS, CYL, [x, y + 0.004, z], [0.06, 0.008, 0.06]);
  kit.mat(GLASS, CYL, [x, y + 0.045, z], [0.008, 0.09, 0.008]);
  kit.mat(GLASS, CYL, [x, y + 0.105, z], [0.1, 0.04, 0.1]);
  if (liquid) kit.cyl("gloss", liquid, [x, y + 0.1, z], 0.085, 0.022);
}

/** A flat cocktail napkin (11 cm square, 6 mm thick) lying on a counter at
 * `y`, turned by `yaw`. */
export function napkin(kit: Kit, [x, y, z]: V3, yaw = 0) {
  kit.box(
    "matte",
    "#d9d2c3",
    [x, y + 0.003, z],
    [0.11, 0.006, 0.11],
    [0, yaw, 0],
  );
}

/** A strip of LED tape: a long thin glow box centered at `[x, y, z]` with
 * size `[w, h, d]`, so it runs along whichever of x or z is long. */
export function ledStrip(
  kit: Kit,
  [x, y, z]: V3,
  [w, h, d]: V3,
  color: THREE.ColorRepresentation = LED_WARM,
) {
  kit.box("glow", color, [x, y, z], [w, h, d]);
}

/** Light-pool materials by color and strength: one material (so one draw call)
 * per pair, shared by every pool of that look. */
const pools = new Map<string, THREE.MeshBasicMaterial>();
/**
 * A soft additive pool of light on the floor, the cheap stand-in for a
 * pendant's cone on the boards. One material (and one draw) per color and
 * strength. `[x, z]` is its center, `d` its diameter in meters, `hex` its
 * color and `strength` (0 to 1) its opacity at the center. It lies 9 mm above
 * the floor (so it can z-fight with a floor decal at that height).
 */
export function lightPool(
  kit: Kit,
  [x, z]: readonly [number, number],
  d: number,
  hex: string,
  strength = 0.22,
) {
  const key = `${hex}|${strength}`;
  let m = pools.get(key);
  if (!m) {
    const c = new THREE.Color(hex).convertLinearToSRGB();
    m = new THREE.MeshBasicMaterial({
      map: canvasTex(128, 128, (ctx) => {
        const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 63);
        const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;
        g.addColorStop(0, `rgba(${rgb},1)`);
        g.addColorStop(0.5, `rgba(${rgb},0.4)`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      }),
      transparent: true,
      opacity: strength,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    pools.set(key, m);
  }
  kit.mat(m, UP, [x, 0.009, z], [d, 1, d]);
}

/** Haze-cone materials by color and strength, as for `pools`. */
const hazes = new Map<string, THREE.MeshBasicMaterial>();
/**
 * A cone of haze from a fixture at `from` down to the floor point `to`:
 * additive, fading toward the far end, open at both ends (so it can be seen
 * from inside). `r` is the radius in meters where it lands; `strength` is its
 * opacity at the fixture end.
 */
export function hazeCone(
  kit: Kit,
  from: V3,
  to: V3,
  r: number,
  hex: string,
  strength = 0.12,
) {
  const key = `${hex}|${strength}`;
  let m = hazes.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      map: canvasTex(4, 64, (ctx) => {
        const g = ctx.createLinearGradient(0, 0, 0, 64);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 4, 64);
      }),
      color: new THREE.Color(hex),
      transparent: true,
      opacity: strength,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    hazes.set(key, m);
  }
  const v = new THREE.Vector3(
    to[0] - from[0],
    to[1] - from[1],
    to[2] - from[2],
  );
  const len = v.length();
  // The unit cone has its apex at +y. `q` turns -y onto the direction of travel
  // (from to to), so it turns +y (the apex) onto the opposite way: toward
  // `from`, which is where the fixture is.
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, -1, 0),
    v.clone().normalize(),
  );
  const e = new THREE.Euler().setFromQuaternion(q);
  const mid: V3 = [
    (from[0] + to[0]) / 2,
    (from[1] + to[1]) / 2,
    (from[2] + to[2]) / 2,
  ];
  kit.mat(m, CONE, mid, [r * 2, len, r * 2], [e.x, e.y, e.z]);
}

/**
 * A theatrical par can hung at `at` (its center), aimed along `aim` (a
 * direction, not a point; it need not be unit length), with a lit lens in
 * `hex`. A clamp bar rises 20 cm above it to the truss or ceiling.
 */
export function parCan(kit: Kit, at: V3, aim: V3, hex: string) {
  const v = new THREE.Vector3(...aim).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, -1, 0),
    v,
  );
  const e = new THREE.Euler().setFromQuaternion(q);
  const rot: V3 = [e.x, e.y, e.z];
  kit.cyl("matte", "#17151a", at, 0.17, 0.24, rot);
  const tip: V3 = [
    at[0] + v.x * 0.125,
    at[1] + v.y * 0.125,
    at[2] + v.z * 0.125,
  ];
  kit.cyl("glow", hdr(hex, 2.6), tip, 0.15, 0.012, rot);
  // the c-clamp and the bar that hangs it
  kit.box("metal", "#8b8f98", [at[0], at[1] + 0.2, at[2]], [0.04, 0.16, 0.04]);
}

/**
 * A moving head hung from `at` (the underside of the truss): a base, two
 * yoke arms (always along world x) and a head with a lit lens in `hex`, aimed
 * along `aim` (a direction, not a point).
 */
export function movingHead(kit: Kit, at: V3, aim: V3, hex: string) {
  const v = new THREE.Vector3(...aim).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, -1, 0),
    v,
  );
  const e = new THREE.Euler().setFromQuaternion(q);
  const rot: V3 = [e.x, e.y, e.z];
  kit.box("matte", "#121116", [at[0], at[1] - 0.04, at[2]], [0.3, 0.08, 0.3]);
  kit.box(
    "matte",
    "#121116",
    [at[0] - 0.19, at[1] - 0.26, at[2]],
    [0.05, 0.4, 0.1],
  );
  kit.box(
    "matte",
    "#121116",
    [at[0] + 0.19, at[1] - 0.26, at[2]],
    [0.05, 0.4, 0.1],
  );
  const hc: V3 = [at[0], at[1] - 0.3, at[2]];
  kit.cyl("matte", "#1b1a20", hc, 0.28, 0.34, rot);
  const tip: V3 = [hc[0] + v.x * 0.17, hc[1] + v.y * 0.17, hc[2] + v.z * 0.17];
  kit.cyl("glow", hdr(hex, 2.8), tip, 0.24, 0.012, rot);
}

/**
 * A box truss run along x or z (`axis`) centered at `[x, y, z]`, `len` long
 * and 0.28 m square: four chords with a vertical strut every half meter on
 * each side, painted black. It does not sag.
 */
export function truss(kit: Kit, [x, y, z]: V3, len: number, axis: "x" | "z") {
  const along = axis === "x";
  const size = (a: number, b: number, c: number): V3 =>
    along ? [a, b, c] : [c, b, a];
  for (const dy of [-0.14, 0.14])
    for (const dz of [-0.14, 0.14])
      kit.box(
        "metal",
        "#202226",
        [x + (along ? 0 : dz), y + dy, z + (along ? dz : 0)],
        size(len, 0.035, 0.035),
      );
  for (let t = -len / 2 + 0.25; t < len / 2; t += 0.5)
    for (const dz of [-0.14, 0.14])
      kit.box(
        "metal",
        "#202226",
        [x + (along ? t : dz), y, z + (along ? dz : t)],
        size(0.025, 0.28, 0.025),
      );
}

/** A lit green EXIT sign (a 34 x 15 cm plate on a pale backing) facing +z over
 * a door at `[x, y, z]`. Its `yaw` turns the plate, though not the backing's
 * offset (see the finding on this file). */
export function exitSign(kit: Kit, [x, y, z]: V3, yaw = 0) {
  kit.mat(
    sign(
      "exit",
      128,
      56,
      (ctx, w, h) => {
        ctx.fillStyle = "#0c3b1c";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#7dffa0";
        ctx.font = `800 ${h * 0.62}px ${PRINT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("EXIT", w / 2, h / 2 + 2);
      },
      1.1,
    ),
    new THREE.PlaneGeometry(1, 1),
    [x, y, z],
    [0.34, 0.15, 1],
    [0, yaw, 0],
  );
  kit.box(
    "matte",
    "#cfd0cc",
    [x - Math.sin(yaw) * 0.012, y, z - Math.cos(yaw) * 0.012],
    [0.36, 0.17, 0.02],
    [0, yaw, 0],
  );
}

/**
 * A hand-lettered board texture: a title and priced lines, in chalk or marker,
 * on a `w` by `h` pixel canvas (`bg` paper, `ink` letters; `glow` makes the
 * panel self-lit). `key` caches it, so use a distinct key per board. Returns
 * the material to hand to `kit.mat`.
 */
export function boardSign(
  key: string,
  title: string,
  lines: readonly string[],
  {
    bg = "#202622",
    ink = "#ebe6d6",
    w = 256,
    h = 320,
    glow = 0,
  }: Partial<{
    bg: string;
    ink: string;
    w: number;
    h: number;
    glow: number;
  }> = {},
) {
  return sign(
    key,
    w,
    h,
    (ctx) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // chalk dust: faint smears
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      for (let i = 0; i < 9; i++)
        ctx.fillRect(((i * 53) % w) - 10, ((i * 37) % h) - 8, 90, 26);
      ctx.fillStyle = ink;
      ctx.textAlign = "center";
      ctx.font = `700 ${h * 0.11}px ${HAND}`;
      ctx.fillText(title, w / 2, h * 0.16);
      ctx.fillRect(w * 0.2, h * 0.2, w * 0.6, 2);
      ctx.font = `500 ${h * 0.075}px ${HAND}`;
      ctx.textAlign = "left";
      lines.forEach((l, i) =>
        ctx.fillText(l, w * 0.09, h * 0.31 + i * h * 0.1),
      );
    },
    glow,
  );
}

/** Which wall a piece hangs on: north (back), west or east. */
export type Wall = "N" | "W" | "E";
/** The yaw (radians about +y) that turns a +z-facing piece to face into the
 * room from each wall: north faces south, west faces east, east faces west. */
export const WALL_YAW: Record<Wall, number> = {
  N: 0,
  W: Math.PI / 2,
  E: -Math.PI / 2,
};

/**
 * Placement on a room's three walls (the south side is open to the camera):
 * the side walls stand at x = ±`halfX`, the back wall at z = `backZ`.
 * `onWall` turns (wall, a along it, y up, o out from it, into the room) into a
 * room point. `a` is x on the north wall and z on the west and east walls, so
 * it runs left to right as seen from inside on N and E, but right to left on W
 * (toward +z, which is a viewer's left when facing west). `sized` turns a
 * piece's length along the wall, height and thickness into box dimensions
 * (length along x on the north wall, along z on the side walls).
 */
export function wallFrame(halfX: number, backZ: number) {
  return {
    onWall(wall: Wall, a: number, y: number, o = 0): V3 {
      if (wall === "N") return [a, y, backZ + o];
      if (wall === "W") return [-halfX + o, y, a];
      return [halfX - o, y, a];
    },
    sized(wall: Wall, len: number, h: number, t: number): V3 {
      return wall === "N" ? [len, h, t] : [t, h, len];
    },
  };
}

/**
 * A framed painting: a moody dusk landscape in a gilt frame, `w` by `h`
 * meters, centered at `a` along `wall` and `y` up (see `wallFrame`). `sky` is
 * the gradient's top and lower color and `land` the ridge color. `tall` draws
 * a portrait canvas. `key` caches the canvas, so use a distinct one per
 * picture. The ridge shapes depend on `w` and `h`, so equal sizes look alike.
 */
export function framedPicture(
  kit: Kit,
  frame: ReturnType<typeof wallFrame>,
  wall: Wall,
  a: number,
  y: number,
  w: number,
  h: number,
  key: string,
  sky: readonly [string, string],
  land: string,
  tall = false,
) {
  const img = sign(key, tall ? 128 : 192, tall ? 192 : 128, (ctx, cw, ch) => {
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, sky[0]);
    g.addColorStop(0.7, sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
    // a low moon, two ridges and a lit window, brushy and dark
    ctx.fillStyle = "rgba(240,214,150,0.85)";
    ctx.beginPath();
    ctx.arc(cw * 0.7, ch * 0.32, ch * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = land;
    ctx.beginPath();
    ctx.moveTo(0, ch);
    for (let x = 0; x <= cw; x += 8)
      ctx.lineTo(x, ch * (0.62 + 0.08 * Math.sin(x * 0.07 + w * 9)));
    ctx.lineTo(cw, ch);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.moveTo(0, ch);
    for (let x = 0; x <= cw; x += 8)
      ctx.lineTo(x, ch * (0.78 + 0.06 * Math.cos(x * 0.11 + h * 7)));
    ctx.lineTo(cw, ch);
    ctx.fill();
    ctx.fillStyle = "#ffcf8a";
    ctx.fillRect(cw * 0.3, ch * 0.7, 5, 6);
  });
  kit.mat(
    img,
    FACE,
    frame.onWall(wall, a, y, 0.03),
    [w, h, 1],
    [0, WALL_YAW[wall], 0],
  );
  // the frame: four gilt bars
  const f = 0.045;
  const bar = (da: number, dy: number, sw: number, sh: number) =>
    kit.box(
      "metal",
      "#8a6a30",
      frame.onWall(wall, a + da, y + dy, 0.025),
      frame.sized(wall, sw, sh, 0.035),
    );
  bar(0, h / 2 + f / 2, w + f * 2, f);
  bar(0, -h / 2 - f / 2, w + f * 2, f);
  bar(-w / 2 - f / 2, 0, f, h);
  bar(w / 2 + f / 2, 0, f, h);
}

/**
 * A tufted banquette against the west or east wall (`side`; the wall stands at
 * x = -/+`halfX`), from `z0` to `z1`, `depth` deep: a plinth, a cushion per
 * meter, a tall back with brass buttons, in `leather` (any hex). Its seat
 * front faces into the room; it stands 4 cm off the wall.
 */
export function banquette(
  kit: Kit,
  side: "W" | "E",
  halfX: number,
  z0: number,
  z1: number,
  leather: string,
  depth = 0.5,
) {
  const dir = side === "W" ? 1 : -1; // from the wall into the room
  const wallX = side === "W" ? -halfX : halfX;
  const zc = (z0 + z1) / 2;
  const len = z1 - z0;
  const xAt = (o: number) => wallX + dir * (0.04 + o);
  kit.box(
    "matte",
    "#1a0b0f",
    [xAt(depth / 2 + 0.01), 0.15, zc],
    [depth, 0.3, len],
  );
  const n = Math.max(1, Math.round(len));
  for (let i = 0; i < n; i++)
    kit.box(
      "matte",
      leather,
      [xAt(depth / 2 + 0.03), 0.37, z0 + (i + 0.5) * (len / n)],
      [depth, 0.14, len / n - 0.02],
    );
  kit.box("matte", leather, [xAt(0.08), 0.82, zc], [0.16, 0.78, len]);
  for (let z = z0 + 0.15; z < z1; z += 0.2)
    for (const y of [0.7, 0.95])
      kit.box(
        "metal",
        BRASS,
        [xAt(0.17), y + ((((z * 5) % 2) + 2) % 2 < 1 ? 0 : 0.12), z],
        [0.016, 0.03, 0.03],
      );
  kit.box("metal", BRASS, [xAt(0.16), 1.2, zc], [0.02, 0.02, len]);
}

/** A bare filament bulb on a cord from `y` (the ceiling) down `drop` meters,
 * with a brass socket and a glowing bulb at the end. */
export function bareBulb(kit: Kit, [x, y, z]: V3, drop: number) {
  kit.cyl("matte", "#141211", [x, y - drop / 2, z], 0.008, drop);
  kit.cyl("metal", BRASS, [x, y - drop - 0.02, z], 0.035, 0.06);
  kit.sphere("glow", BULB, [x, y - drop - 0.1, z], [0.08, 0.11, 0.08]);
}

/**
 * An upright piano at `[x, z]` (its back center), turned by `yaw` about y
 * (0 faces its keyboard along +x; the pianist sits at +x). A black cabinet
 * `len` long, a key slip with white and black keys, a music stand with a
 * sheet, brass pedals and a bench.
 */
export function upright(
  kit: Kit,
  [wx, wz]: readonly [number, number],
  yaw: number,
  len = 1.6,
) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  // local (lx along the keyboard's facing, ly up, lz along the cabinet) -> room
  const at = (lx: number, ly: number, lz: number): V3 => [
    wx + lx * c + lz * s,
    ly,
    wz - lx * s + lz * c,
  ];
  const rot: V3 = [0, yaw, 0];
  kit.box("gloss", "#0e0c0e", at(0.3, 0.65, 0), [0.6, 1.3, len], rot);
  kit.box("gloss", "#0e0c0e", at(0.32, 1.31, 0), [0.64, 0.03, len + 0.04], rot);
  kit.box("gloss", "#0e0c0e", at(0.6, 0.74, 0), [0.14, 0.07, len - 0.04], rot);
  kit.box(
    "matte",
    "#eee8d8",
    at(0.64, 0.782, 0),
    [0.2, 0.012, len - 0.12],
    rot,
  );
  // black keys in groups of two and three
  const n = Math.floor((len - 0.12) / 0.07);
  for (let i = 0; i < n; i++)
    if (![2, 6].includes(i % 7))
      kit.box(
        "matte",
        "#0a0a0c",
        at(0.68, 0.792, -(len - 0.12) / 2 + (i + 1) * 0.07),
        [0.1, 0.014, 0.035],
        rot,
      );
  // music stand with a sheet, and a pair of pedals
  kit.box("gloss", "#0e0c0e", at(0.5, 1.02, 0), [0.03, 0.34, len - 0.2], rot);
  kit.box("matte", "#e8e2d0", at(0.52, 1.04, -0.2), [0.006, 0.26, 0.4], rot);
  for (const dz of [-0.12, 0.12])
    kit.box("metal", BRASS, at(0.58, 0.08, dz), [0.1, 0.02, 0.05], rot);
  // the bench, a padded seat on four legs
  kit.box("matte", "#3a2418", at(1.05, 0.45, 0), [0.36, 0.08, 1.0], rot);
  for (const dz of [-0.42, 0.42])
    for (const dx of [-0.14, 0.14])
      kit.box(
        "matte",
        "#241410",
        at(1.05 + dx, 0.2, dz),
        [0.04, 0.4, 0.04],
        rot,
      );
}

/**
 * A black-and-white hex tile floor texture for `Floor`'s `map`, tiled over
 * `width` (x) by `depth` (z) meters: a third of the tiles dark, every tile the
 * same size and the grout a shade off its tile, so no dark dot reads as a
 * hole. Tiles are 9 cm across the flats. The 104 by 60 px canvas is three
 * tiles wide and two rows tall (0.27 by 0.156 m), repeated to fill the floor.
 */
export function hexTileMap(width: number, depth: number) {
  const r = 20; // hex radius in px (corner to center)
  const w = Math.sqrt(3) * r;
  const t = canvasTex(104, 60, (ctx) => {
    ctx.fillStyle = "#a8a296";
    ctx.fillRect(0, 0, 104, 60);
    for (let j = -1; j <= 3; j++)
      for (let i = -1; i <= 4; i++) {
        const cx = (i + (j & 1) / 2) * w;
        const cy = j * 1.5 * r + r;
        const q = i - (j - (j & 1)) / 2;
        const dark = (((q - j) % 3) + 3) % 3 === 0;
        ctx.fillStyle = dark ? "#34343a" : "#e4e0d6";
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k + Math.PI / 6;
          const px = cx + Math.cos(a) * (r - 1.2);
          const py = cy + Math.sin(a) * (r - 1.2);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.fill();
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(width / 0.27, depth / 0.156);
  return t;
}
