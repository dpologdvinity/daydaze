// Draws the same bounded telescope field that the player can photograph.
// Optical offsets move the objects across the canvas; zoom enlarges the field
// detail. The fictional city sky is a stylized drawing, not an astronomy atlas.
import {
  CELESTIAL_TARGETS,
  aimFor,
  availableCelestial,
  moonPhase,
  type Aim,
  type CelestialMoment,
  type CelestialTarget,
  type Lens,
} from "../../../../game/hobbies/celestial.ts";

export function drawEyepiece(
  canvas: HTMLCanvasElement,
  target: CelestialTarget,
  aim: Aim,
  moment: CelestialMoment,
  lens: Lens,
): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const size = canvas.width;
  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size * 0.7,
  );
  gradient.addColorStop(0, "#202d46");
  gradient.addColorStop(1, "#050714");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const object = CELESTIAL_TARGETS.find(({ id }) => id === target);
  if (!object || !availableCelestial(moment).includes(target)) {
    ctx.fillStyle = "#8790a9";
    ctx.font = "18px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Out of view", size / 2, size / 2);
    return true;
  }
  const center = aimFor(target, moment);
  const scale = lens === "zoom" ? 0.9 : 0.62;
  const xOffset = ((center.azimuth - aim.azimuth) * size) / 75;
  const yOffset = ((aim.elevation - center.elevation) * size) / 75;
  const x = (point: number) =>
    size / 2 + ((point - 50) / 100) * size * scale + xOffset;
  const y = (point: number) =>
    size / 2 + ((point - 50) / 100) * size * scale + yOffset;
  ctx.strokeStyle = "#506888";
  ctx.lineWidth = 1;
  if (object.points.length > 1 && target !== "jupiter") {
    ctx.beginPath();
    object.points.forEach(([px, py], i) =>
      i === 0 ? ctx.moveTo(x(px), y(py)) : ctx.lineTo(x(px), y(py)),
    );
    ctx.stroke();
  }
  object.points.forEach(([px, py], i) => {
    const radius =
      target === "moon"
        ? size * 0.12 * scale
        : target === "venus" || (target === "jupiter" && i === 0)
          ? 9 * scale
          : 3 * scale;
    ctx.fillStyle = target === "lantern-nebula" ? "#a9d9ff" : "#fff5cc";
    ctx.beginPath();
    ctx.arc(x(px), y(py), radius, 0, Math.PI * 2);
    ctx.fill();
    if (target === "moon" && moonPhase(moment.cycle) !== "full") {
      ctx.fillStyle = "#202d46";
      const phase = moonPhase(moment.cycle);
      const shift =
        phase === "new" ? 0 : phase === "first-quarter" ? -radius : radius;
      ctx.beginPath();
      ctx.arc(x(px) + shift, y(py), radius, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  return true;
}
