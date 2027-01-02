// A finished sky journal earns a framed map for the player's own apartment,
// part of `activities/stargazing` and mounted by `../../home/Apartment.tsx`.
// The chart is drawn once to a canvas texture: all eight targets as their
// star patterns, four to a row, titled in a gold-ruled navy frame.
import { constellationComplete } from "../../../../game/hobbies/celestial.ts";
import { telescopeDesk } from "./session.ts";
import { useEffect, useMemo } from "react";
import {
  skyComplete,
  SKY_TARGETS,
} from "../../../../game/events/stargazing.ts";
import { canvasTex } from "../../shared/materials.ts";
import { account } from "../../../net/account.ts";
import { readSkyJournal } from "./journal.ts";

/**
 * Paint the 1024 x 640 chart: a frame, a title, and each target's
 * constellation. Points are 0-100 percent, scaled to a 180 x 165 cell.
 */
function drawChart(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#101c2e";
  ctx.fillRect(0, 0, 1024, 640);
  ctx.strokeStyle = "#cca96d";
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 984, 600);
  ctx.fillStyle = "#e9cf9e";
  ctx.textAlign = "center";
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText("DAYDAZE · THE NIGHT SKY", 512, 65);
  SKY_TARGETS.forEach((target, index) => {
    const x = 42 + (index % 4) * 240;
    const y = 95 + Math.floor(index / 4) * 245;
    ctx.strokeStyle = "#657d9b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    target.points.forEach(([px, py], step) => {
      const sx = x + px * 1.8;
      const sy = y + py * 1.65;
      if (step === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    ctx.fillStyle = "#f9edc5";
    for (const [px, py] of target.points) {
      ctx.beginPath();
      ctx.arc(
        x + px * 1.8,
        y + py * 1.65,
        target.id === "moon" ? 15 : 4,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.font = "18px Georgia, serif";
    ctx.fillText(target.title, x + 100, y + 200);
  });
}

/**
 * The framed chart on the apartment wall at x = 3.92, facing west (-x) into
 * the room; the texture is created once and disposed on unmount.
 */
function FramedChart() {
  const texture = useMemo(() => canvasTex(1024, 640, drawChart), []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group
      position={[3.92, 1.85, 0.25]}
      rotation-y={-Math.PI / 2}
      name="apartment-star-chart"
    >
      <mesh>
        <boxGeometry args={[0.94, 0.62, 0.035]} />
        <meshStandardMaterial
          color="#b88955"
          metalness={0.27}
          roughness={0.64}
        />
      </mesh>
      <mesh position-z={0.021}>
        <planeGeometry args={[0.88, 0.55]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

/**
 * Shows the framed chart once every sky target is in the journal. Waits for a
 * signed-in player's cloud save (`cloudReady`) so the journal it reads is her
 * account's, not a stale one. The journal is read on each render (not
 * subscribed), so it appears the next time the apartment renders.
 */
export function StarChart() {
  const { me, cloudReady } = account.use();
  const { journal } = telescopeDesk.use();
  return (!me || me.isGuest || cloudReady) &&
    (skyComplete(readSkyJournal()) || constellationComplete(journal)) ? (
    <FramedChart />
  ) : null;
}
