// The shared poster atlas painter: eight designs on a 4 x 2 sheet, drawn into
// any 2D context. Split out of details.ts so a test can run it without the
// canvas textures that file builds at import. Every room shares this atlas at
// every age, so it carries no alcohol imagery.

/** Atlas layout: columns and rows of 128 px cells. */
export const POSTER_COLS = 4;
export const POSTER_ROWS = 2;

// Eight poster designs in one atlas: gig bills, a sunset, a soda cup (no
// alcohol imagery: every room shares this atlas at every age), a palm,
// stripes, a star, a heart and a moon. Exported so a test can inspect it.
export function drawPosters(ctx: CanvasRenderingContext2D) {
  const W = 128;
  const H = 128;
  const designs: ((x: number, y: number) => void)[] = [
    (x, y) => {
      ctx.fillStyle = "#ff2f9a";
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = "#ffe14d";
      ctx.font = "bold 30px sans-serif";
      ctx.fillText("LIVE", x + 14, y + 44);
      ctx.fillStyle = "#1a0820";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText("FRI · SAT · SUN", x + 14, y + 70);
      ctx.fillRect(x + 14, y + 84, 100, 4);
      ctx.fillText("DOORS 9PM", x + 14, y + 108);
    },
    (x, y) => {
      const g = ctx.createLinearGradient(0, y, 0, y + H);
      g.addColorStop(0, "#3a0a6a");
      g.addColorStop(0.55, "#ff6a3d");
      g.addColorStop(1, "#ffd27a");
      ctx.fillStyle = g;
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath();
      ctx.arc(x + 64, y + 78, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2a0838";
      for (let k = 0; k < 5; k++) ctx.fillRect(x, y + 92 + k * 7, W, 3);
    },
    (x, y) => {
      ctx.fillStyle = "#12324a";
      ctx.fillRect(x, y, W, H);
      ctx.strokeStyle = "#7af0ff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + 36, y + 40);
      ctx.lineTo(x + 92, y + 40);
      ctx.lineTo(x + 84, y + 104);
      ctx.lineTo(x + 44, y + 104);
      ctx.closePath();
      ctx.moveTo(x + 72, y + 40);
      ctx.lineTo(x + 80, y + 18);
      ctx.lineTo(x + 94, y + 18);
      ctx.stroke();
      ctx.fillStyle = "#ff5aa8";
      ctx.beginPath();
      ctx.arc(x + 64, y + 74, 10, 0, Math.PI * 2);
      ctx.fill();
    },
    (x, y) => {
      ctx.fillStyle = "#ffcf5a";
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = "#1f6b4a";
      ctx.fillRect(x + 60, y + 50, 8, 70);
      for (let k = 0; k < 6; k++) {
        ctx.save();
        ctx.translate(x + 64, y + 50);
        ctx.rotate((k / 6) * Math.PI * 2);
        ctx.beginPath();
        ctx.ellipse(22, 0, 24, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    (x, y) => {
      const cols = ["#ff2f6a", "#ffb02e", "#3dd6a0", "#5ab0ff", "#c04dff"];
      cols.forEach((c, k) => {
        ctx.fillStyle = c;
        ctx.fillRect(x, y + (k * H) / cols.length, W, H / cols.length);
      });
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText("SUMMER", x + 18, y + 72);
    },
    (x, y) => {
      ctx.fillStyle = "#0e0a24";
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = "#ffe14d";
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 18 : 44;
        const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
        ctx.lineTo(x + 64 + Math.cos(a) * r, y + 60 + Math.sin(a) * r);
      }
      ctx.fill();
      ctx.font = "bold 13px sans-serif";
      ctx.fillText("ALL STARS", x + 30, y + 120);
    },
    (x, y) => {
      ctx.fillStyle = "#ffd6e8";
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = "#e0185a";
      ctx.beginPath();
      ctx.moveTo(x + 64, y + 104);
      ctx.bezierCurveTo(x + 4, y + 60, x + 30, y + 14, x + 64, y + 42);
      ctx.bezierCurveTo(x + 98, y + 14, x + 124, y + 60, x + 64, y + 104);
      ctx.fill();
    },
    (x, y) => {
      const g = ctx.createRadialGradient(x + 64, y + 64, 4, x + 64, y + 64, 90);
      g.addColorStop(0, "#5a3aa8");
      g.addColorStop(1, "#120628");
      ctx.fillStyle = g;
      ctx.fillRect(x, y, W, H);
      ctx.fillStyle = "#fff4c8";
      ctx.beginPath();
      ctx.arc(x + 70, y + 56, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#120628";
      ctx.beginPath();
      ctx.arc(x + 84, y + 46, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff4c8";
      for (let k = 0; k < 14; k++)
        ctx.fillRect(x + ((k * 37) % W), y + ((k * 53) % H), 2, 2);
    },
  ];
  designs.forEach((draw, i) =>
    draw((i % POSTER_COLS) * W, Math.floor(i / POSTER_COLS) * H),
  );
}
