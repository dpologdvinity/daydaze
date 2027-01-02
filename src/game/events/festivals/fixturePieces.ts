// Deterministic primitive plans for reusable festival fixtures. The renderer
// batches each shape/material across a kit and owns its GPU resources.
import type { FestivalSite, FixtureDetail, Point3 } from "./decor.ts";
export type FixturePiece = {
  kind: "box" | "orb" | "cylinder" | "flag";
  at: Point3;
  size: Point3;
  color: string;
  glow: boolean;
  tilt: number;
};

/** Build overhead bunting, wire, lantern caps and ornaments, or a roof topper.
 * Compact fixtures fit inside low-ceiling walk-ins. All coordinates are meters. */
export function fixturePieces(
  site: FestivalSite,
  detail: FixtureDetail,
): FixturePiece[] {
  const [main, trim, light] = site.palette;
  const pieces: FixturePiece[] = [];
  const add = (
    kind: FixturePiece["kind"],
    at: Point3,
    size: Point3,
    color: string,
    glow = false,
    tilt = 0,
  ) => pieces.push({ kind, at, size, color, glow, tilt });
  if (site.ornament === "rosette") {
    // A layered floral medallion over the sign, with an inset enamel center.
    // All pieces remain above the established stall roof.
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      add(
        "orb",
        [Math.cos(angle) * 0.18, 0.65 + Math.sin(angle) * 0.18, 1.02],
        [0.19, 0.19, 0.07],
        trim,
      );
    }
    add("orb", [0, 0.65, 1.07], [0.28, 0.28, 0.1], main);
    add("orb", [0, 0.65, 1.13], [0.12, 0.12, 0.07], light, true);
  }
  if (site.kit === "stall") {
    add("box", [0, 0, 0], [site.width, 0.14, 1.9], main);
    add("box", [0, 0.09, 0], [site.width + 0.12, 0.06, 2.02], trim);
    for (const x of [-site.width / 2 + 0.18, site.width / 2 - 0.18]) {
      add("box", [x, -0.26, -0.7], [0.07, 0.5, 0.07], trim);
      add("box", [x, -0.26, 0.7], [0.07, 0.5, 0.07], trim);
      add("orb", [x, 0.24, 0.85], [0.22, 0.22, 0.22], light, true);
      add("cylinder", [x, 0.11, 0.85], [0.16, 0.15, 0.16], trim);
    }
    return pieces;
  }
  const compact = site.compact === true;
  const sag = compact ? 0.045 : 0.34;
  const count = detail === "low" ? 6 : 10;
  let previous: Point3 = [-site.width / 2, 0, 0];
  for (let i = 1; i <= count; i++) {
    const fraction = i / count;
    const next: Point3 = [
      (fraction - 0.5) * site.width,
      -4 * sag * fraction * (1 - fraction),
      0,
    ];
    const dx = next[0] - previous[0],
      dy = next[1] - previous[1];
    add(
      "box",
      [(next[0] + previous[0]) / 2, (next[1] + previous[1]) / 2, 0],
      [Math.hypot(dx, dy), 0.018, 0.018],
      trim,
      false,
      Math.atan2(dy, dx),
    );
    const size = compact ? 0.14 : 0.33;
    if (site.kit === "lanterns") {
      add(
        "orb",
        [next[0], next[1] - size * 0.72, 0],
        [size, size * 1.13, size],
        i % 2 ? main : light,
        true,
      );
      for (const offset of [-1, 1])
        add(
          "cylinder",
          [next[0], next[1] - size * 0.72 + offset * size * 0.54, 0],
          [size * 0.42, size * 0.13, size * 0.42],
          trim,
        );
      add(
        "box",
        [next[0], next[1] - size * 1.45, 0],
        [0.025, size * 0.28, 0.025],
        trim,
      );
    } else {
      add(
        "flag",
        [next[0], next[1] - 0.29, 0],
        [0.38, 0.55, 0.03],
        i % 2 ? main : trim,
      );
      add(
        "orb",
        [next[0], next[1] + 0.02, 0],
        [0.095, 0.095, 0.095],
        light,
        true,
      );
    }
    previous = next;
  }
  if (site.sign)
    for (const x of [-1.13, 1.13])
      add("box", [x, -0.47, 0], [0.025, 0.29, 0.025], trim);
  return pieces;
}
