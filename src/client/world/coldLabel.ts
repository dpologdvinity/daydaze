// The shared red "COLD" sprite material for the dev panel's sick-NPC labels,
// drawn once on a canvas and reused by every NPC that joins the cold sim.
import * as THREE from "three";

/** Cached material, built on first use. */
let coldLabelMaterial: THREE.SpriteMaterial | null = null;
/**
 * The shared sprite material for the floating "COLD" tag above sick NPCs
 * (drawn once; depth test is off so it shows through walls). Null where there
 * is no DOM (Node tests) or no 2D context.
 */
export function getColdLabelMaterial(): THREE.SpriteMaterial | null {
  if (coldLabelMaterial) return coldLabelMaterial;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 48;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "rgba(180, 30, 50, 0.9)";
  ctx.beginPath();
  ctx.roundRect(4, 4, 152, 40, 10);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("COLD", 80, 25);
  const tex = new THREE.CanvasTexture(c);
  coldLabelMaterial = new THREE.SpriteMaterial({
    map: tex,
    depthTest: false,
    transparent: true,
  });
  return coldLabelMaterial;
}
