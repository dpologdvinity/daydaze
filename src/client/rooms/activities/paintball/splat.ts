// One paintball mark drawn into a 2D canvas: an irregular blob of paint with a
// few thin spokes that end in droplets and a scatter of fine spatter around
// it, the way a ball bursts on a wall or the sand. The caller sets the fill
// and stroke colors first; the mark is drawn in them. Used for the old marks
// on the ground (white, tinted by a material) and for the ones on the bunkers'
// vinyl (painted straight into their textures). It leaves `lineCap` set to
// "round" and `lineWidth` at the last spoke's width, so a caller drawing
// lines afterward must set them itself.

/** Draw one mark centered on (x, y); `r` is the blob's radius in pixels and
 * the spatter reaches about 3r. `rnd` is a seeded [0, 1) sequence so every
 * load looks the same. */
export function drawSplat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rnd: () => number,
): void {
  // the blob: eleven jittered points (radius 0.72 to 1.22 of `r`) joined by
  // quadratic curves through the midpoints, so the outline is smooth
  const n = 11;
  const pts: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const rr = r * (0.72 + rnd() * 0.5);
    pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
  }
  const first = pts[0];
  const last = pts[n - 1];
  if (!first || !last) return;
  ctx.beginPath();
  ctx.moveTo((first[0] + last[0]) / 2, (first[1] + last[1]) / 2);
  for (let k = 0; k < n; k++) {
    const p = pts[k];
    const q = pts[(k + 1) % n];
    if (!p || !q) continue;
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.fill();
  // spokes (four to seven) of paint thrown outward, each ending in a drop
  ctx.lineCap = "round";
  for (let k = 0, m = 4 + Math.floor(rnd() * 4); k < m; k++) {
    const a = rnd() * Math.PI * 2;
    const len = r * (1.3 + rnd() * 1.5);
    const w = r * (0.1 + rnd() * 0.1);
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
    ctx.beginPath();
    // 7 rad is a little over a full turn (2 pi), which closes the circle
    ctx.arc(x + Math.cos(a) * len, y + Math.sin(a) * len, w * 0.9, 0, 7);
    ctx.fill();
  }
  // fine spatter further out (six to eleven specks)
  for (let k = 0, m = 6 + Math.floor(rnd() * 6); k < m; k++) {
    const a = rnd() * Math.PI * 2;
    const d = r * (1.4 + rnd() * 1.6);
    ctx.beginPath();
    ctx.arc(
      x + Math.cos(a) * d,
      y + Math.sin(a) * d,
      r * (0.05 + rnd() * 0.08),
      0,
      7,
    );
    ctx.fill();
  }
}
