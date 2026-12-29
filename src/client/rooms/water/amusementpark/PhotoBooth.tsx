// The midway's retro instant-photo attraction and its walk-up interaction: a
// velvet-curtained booth at the west end of the park (`BOOTH_AT` in
// `src/game/avatar/photoBooth.ts`), turned to face east, with canvas-drawn
// sample prints, an approach mat and pose markers, a kiosk and a camera model.
// Walking up (or tapping the sign) opens the shared booth session in
// `../../../net/photoBooth.ts` and `photoBoothStore.ts`; the portrait scene
// itself is elsewhere. Used by `../AmusementPark.tsx`. Meters, room space.
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  BOOTH_APPROACH,
  BOOTH_AT,
  BOOTH_DEPTH,
  BOOTH_WIDTH,
  nearBooth,
} from "../../../../game/avatar/photoBooth.ts";
import { areaOf } from "../../../../game/area.ts";
import { ROOMS } from "../../../../game/rooms.ts";
import type { Vec2 } from "../../../../game/core/walk.ts";
import {
  boothProximity,
  leaveBoothRoom,
  tickBooth,
} from "../../../net/photoBooth.ts";
import { booth, openBooth } from "../../../net/photoBoothStore.ts";
import { walkTo, type Player } from "../../../world/PlayerController.tsx";
import { MARQUEE, NeonText } from "../../shared/Neon.tsx";
import { Prop } from "../../shared/Prop.tsx";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";

/** A plain colored box: `size` and center `at` (meters), local to the booth. */
function Box({
  size,
  at,
  color,
  metalness = 0,
}: {
  size: [number, number, number];
  at: [number, number, number];
  color: string;
  metalness?: number;
}) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        metalness={metalness}
        roughness={0.6}
      />
    </mesh>
  );
}

// Smooth pleats share one geometry and one material, including the close view.
// Built at module load (the pleat is a cosine across x), never disposed (the
// meshes using them pass `dispose={null}`).
const curtain = new THREE.PlaneGeometry(2.85, 2.6, 104, 12);
const points = curtain.getAttribute("position");
for (let i = 0; i < points.count; i++) {
  const x = points.getX(i);
  const y = points.getY(i);
  points.setZ(i, Math.cos(x * 30 + Math.sin(y * 2) * 0.12) * 0.065);
}
curtain.computeVertexNormals();
const velvet = new THREE.MeshStandardMaterial({
  color: "#a33b5d",
  roughness: 0.94,
});

/** A canvas texture drawn by `draw`, or null where there is no DOM (tests) or
 * no 2D context. */
function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Draws one tilted instant-photo print at (x, y) on the canvas: `w` wide,
 * turned `angle` radians, a gradient picture with one silhouette (or two if
 * `pair`), a hand-lettered `caption` and a small "dd" mark. */
function drawInstantPrint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  angle: number,
  topColor: string,
  bottomColor: string,
  caption: string,
  pair: boolean,
) {
  const pad = w * 0.08;
  const foot = w * 0.26;
  const imgW = w - pad * 2;
  const imgH = imgW;
  const h = pad + imgH + foot;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = "rgba(18, 6, 20, 0.55)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = "#fffaf4";
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowColor = "transparent";
  const gx = -w / 2 + pad;
  const gy = -h / 2 + pad;
  const grad = ctx.createLinearGradient(gx, gy, gx, gy + imgH);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  ctx.fillStyle = grad;
  ctx.fillRect(gx, gy, imgW, imgH);
  // Stylized retro silhouettes inside the instant print.
  ctx.fillStyle = "rgba(42, 18, 42, 0.72)";
  const drawFigure = (cx: number, scale: number) => {
    ctx.beginPath();
    ctx.arc(cx, gy + imgH * 0.44, imgW * 0.13 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(
      cx,
      gy + imgH * 0.86,
      imgW * 0.21 * scale,
      imgH * 0.28 * scale,
      0,
      Math.PI,
      0,
    );
    ctx.fill();
  };
  if (pair) {
    drawFigure(gx + imgW * 0.34, 0.92);
    drawFigure(gx + imgW * 0.66, 0.96);
  } else {
    drawFigure(gx + imgW * 0.5, 1);
  }
  ctx.fillStyle = "#3a2a3a";
  ctx.font = `italic ${Math.round(foot * 0.42)}px Georgia, serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(caption, gx, gy + imgH + foot * 0.52);
  ctx.fillStyle = "#ff2f9a";
  ctx.font = `bold ${Math.round(foot * 0.28)}px sans-serif`;
  ctx.textAlign = "right";
  ctx.fillText("dd", gx + imgW, gy + imgH + foot * 0.52);
  ctx.restore();
}

/** The booth's canvas-drawn details: a wall of sample prints, the approach
 * mat ("STAND HERE") and the pose markers, each as a material plus the list of
 * textures to dispose. A material is null if its canvas could not be made. */
function createBoothDetails() {
  const printsTex = makeCanvasTexture(384, 448, (ctx) => {
    ctx.fillStyle = "#2b1628";
    ctx.fillRect(0, 0, 384, 448);
    ctx.strokeStyle = "#e7b16c";
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 374, 438);
    ctx.strokeStyle = "rgba(231, 177, 108, 0.4)";
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 348, 412);
    drawInstantPrint(
      ctx,
      126,
      138,
      146,
      -0.09,
      "#ff9c6e",
      "#c94d7c",
      "MIDWAY",
      true,
    );
    drawInstantPrint(
      ctx,
      258,
      198,
      142,
      0.08,
      "#3a2356",
      "#9b4e8d",
      "SMILE!",
      false,
    );
    drawInstantPrint(
      ctx,
      178,
      324,
      152,
      -0.03,
      "#ffd4a3",
      "#f17ea3",
      "BESTIES",
      true,
    );
  });

  const approachTex = makeCanvasTexture(512, 384, (ctx) => {
    ctx.clearRect(0, 0, 512, 384);
    ctx.fillStyle = "rgba(38, 22, 42, 0.88)";
    ctx.beginPath();
    ctx.roundRect(14, 14, 484, 356, 26);
    ctx.fill();
    ctx.strokeStyle = "#e7b16c";
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = "rgba(255, 210, 166, 0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(30, 30, 452, 324, 18);
    ctx.stroke();
    ctx.setLineDash([]);
    // Chevrons pointing into the booth (-Z in local space maps to top of texture).
    ctx.strokeStyle = "#ffd2a6";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const cy of [78, 122]) {
      ctx.beginPath();
      ctx.moveTo(208, cy + 28);
      ctx.lineTo(256, cy);
      ctx.lineTo(304, cy + 28);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(231, 177, 108, 0.2)";
    ctx.strokeStyle = "#e7b16c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(256, 244, 106, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffd2a6";
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("STAND HERE", 256, 244);
  });

  const poseTex = makeCanvasTexture(512, 256, (ctx) => {
    ctx.clearRect(0, 0, 512, 256);
    const drawSpot = (
      x: number,
      radius: number,
      label: string,
      main: boolean,
    ) => {
      ctx.fillStyle = main
        ? "rgba(231, 177, 108, 0.26)"
        : "rgba(255, 210, 166, 0.16)";
      ctx.strokeStyle = main ? "#ffd2a6" : "#e7b16c";
      ctx.lineWidth = main ? 6 : 4;
      ctx.beginPath();
      ctx.arc(x, 128, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd2a6";
      ctx.font = `bold ${main ? 26 : 22}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x, 128);
    };
    // Aligned with PortraitScene doll positions (-0.46, 0, +0.46) across a 1.4m decal.
    drawSpot(512 * (0.5 - 0.46 / 1.4), 48, "PAIR", false);
    drawSpot(256, 56, "SOLO", true);
    drawSpot(512 * (0.5 + 0.46 / 1.4), 48, "PAIR", false);
  });

  return {
    prints: printsTex
      ? new THREE.MeshStandardMaterial({ map: printsTex, roughness: 0.72 })
      : null,
    approach: approachTex
      ? new THREE.MeshStandardMaterial({
          map: approachTex,
          transparent: true,
          roughness: 0.9,
          depthWrite: false,
        })
      : null,
    pose: poseTex
      ? new THREE.MeshStandardMaterial({
          map: poseTex,
          transparent: true,
          roughness: 0.85,
          depthWrite: false,
        })
      : null,
    textures: [printsTex, approachTex, poseTex].filter(
      (tex): tex is THREE.CanvasTexture => tex !== null,
    ),
  };
}

/** The scalloped velvet wall (a back panel, the pleated curtain and a ledge)
 * is also used in the isolated portrait stage. Local to the booth: the wall is
 * at z -0.85, behind the sitter. */
export function BoothBackdrop() {
  return (
    <group>
      <Box size={[2.9, 2.65, 0.1]} at={[0, 1.325, -0.95]} color="#63244c" />
      <mesh
        geometry={curtain}
        material={velvet}
        position={[0, 1.3, -0.85]}
        dispose={null}
      />
      <Box size={[2.46, 0.18, 0.64]} at={[0, 0.48, -0.51]} color="#e7b16c" />
      <Box size={[2.32, 0.16, 0.61]} at={[0, 0.65, -0.51]} color="#4d163a" />
    </group>
  );
}

/**
 * The photo booth on the midway. Each frame it reports whether the player is
 * within 2 m of the approach point (`boothProximity`), and a tap on the sign (or
 * a `visit` request from the booth store) walks her to `BOOTH_APPROACH` and
 * opens the booth when she arrives (or at once if already near). Ticks the
 * booth session twice a second and leaves its room on unmount.
 */
export function PhotoBooth({ player }: { player: Player }) {
  const pending = useRef<Vec2 | null>(null);
  const { visit } = booth.use();
  const lastVisit = useRef(visit);
  const [details, setDetails] = useState<ReturnType<
    typeof createBoothDetails
  > | null>(null);
  useEffect(() => {
    const created = createBoothDetails();
    setDetails(created);
    return () => {
      created.prints?.dispose();
      created.approach?.dispose();
      created.pose?.dispose();
      created.textures.forEach((tex) => tex.dispose());
      setDetails(null);
    };
  }, []);
  useFrame(() => {
    const { x, z } = player.pos;
    const near = nearBooth(x, z) && !player.seat;
    boothProximity(near);
    if (!pending.current) return;
    if (Math.hypot(x - BOOTH_APPROACH[0], z - BOOTH_APPROACH[1]) < 0.55) {
      pending.current = null;
      openBooth();
    } else if (player.walk.target !== pending.current) pending.current = null;
  });
  useEffect(() => {
    boothProximity(nearBooth(player.pos.x, player.pos.z) && !player.seat);
    const timer = window.setInterval(() => tickBooth(Date.now()), 500);
    return () => {
      window.clearInterval(timer);
      leaveBoothRoom();
    };
  }, [player]);
  const approach = useCallback(() => {
    if (nearBooth(player.pos.x, player.pos.z) && !player.seat) {
      // An explicit walk-up interaction may arrive before the next proximity frame.
      boothProximity(true);
      openBooth();
      return;
    }
    walkTo(player, areaOf(ROOMS["amusement-park"]), BOOTH_APPROACH);
    pending.current = player.walk.target;
  }, [player]);
  useEffect(() => {
    if (lastVisit.current === visit) return;
    lastVisit.current = visit;
    approach();
  }, [visit, approach]);
  return (
    <group
      position={[BOOTH_AT[0], 0, BOOTH_AT[1]]}
      rotation-y={Math.PI / 2}
      name="photo-booth"
    >
      <BoothBackdrop />
      <Box
        size={[BOOTH_WIDTH, 0.12, BOOTH_DEPTH]}
        at={[0, 0.06, 0]}
        color="#232331"
      />
      <Box
        size={[BOOTH_WIDTH, 0.28, BOOTH_DEPTH]}
        at={[0, 2.68, 0]}
        color="#a72a60"
      />
      <Box size={[2.7, 0.52, 0.14]} at={[0, 2.54, 1.06]} color="#33202c" />
      <Box
        size={[2.82, 0.06, 0.16]}
        at={[0, 2.83, 1.07]}
        color="#e7b16c"
        metalness={0.5}
      />
      <Box
        size={[2.82, 0.06, 0.16]}
        at={[0, 2.26, 1.07]}
        color="#e7b16c"
        metalness={0.5}
      />
      <NeonText
        position={[0, 2.55, 1.14]}
        text="PHOTO BOOTH"
        color="#ffd2a6"
        font={MARQUEE}
        width={2.55}
      />
      <Box size={[0.16, 2.48, 2]} at={[-1.4, 1.24, 0]} color="#b03a66" />
      <Box size={[0.13, 2.48, 1.6]} at={[1.4, 1.24, -0.22]} color="#b03a66" />
      <Box
        size={[0.11, 2.2, 0.11]}
        at={[-1.3, 1.15, 1.06]}
        color="#e6be83"
        metalness={0.5}
      />
      <Box
        size={[0.11, 2.2, 0.11]}
        at={[1.3, 1.15, 1.06]}
        color="#e6be83"
        metalness={0.5}
      />
      <Box size={[0.52, 1.08, 0.42]} at={[1.02, 0.54, 0.82]} color="#f1b68a" />
      <Box size={[0.43, 0.14, 0.045]} at={[1.02, 0.66, 1.06]} color="#261d2b" />
      <Box
        size={[0.19, 0.08, 0.05]}
        at={[1.02, 0.93, 1.06]}
        color="#55434a"
        metalness={0.7}
      />
      <Box size={[0.42, 0.035, 0.35]} at={[1.02, 0.55, 1.17]} color="#e6be83" />
      <Box
        size={[0.05, 0.51, 0.05]}
        at={[1.02, 1.31, 0.82]}
        color="#302c34"
        metalness={0.55}
      />
      {/* Example instant prints on the inner left wall and lower kiosk panel. */}
      {details?.prints && (
        <>
          <mesh
            position={[-1.312, 1.5, 0.48]}
            rotation-y={Math.PI / 2}
            material={details.prints}
            dispose={null}
          >
            <planeGeometry args={[0.52, 0.6]} />
          </mesh>
          <mesh
            position={[1.02, 0.29, 1.038]}
            material={details.prints}
            dispose={null}
          >
            <planeGeometry args={[0.34, 0.39]} />
          </mesh>
        </>
      )}
      {/* Physical approach mat and interior pose markers matching PortraitScene (-0.46, 0, +0.46). */}
      {details?.approach && (
        <mesh
          position={[0, 0.014, 1.85]}
          rotation-x={-Math.PI / 2}
          material={details.approach}
          dispose={null}
        >
          <planeGeometry args={[1.8, 1.35]} />
        </mesh>
      )}
      {details?.pose && (
        <mesh
          position={[0, 0.124, 0.25]}
          rotation-x={-Math.PI / 2}
          material={details.pose}
          dispose={null}
        >
          <planeGeometry args={[1.4, 0.7]} />
        </mesh>
      )}
      <AssetSlot
        fallback={
          <group position={[1.02, 1.55, 0.82]} rotation-y={-2.5}>
            <Box size={[0.48, 0.32, 0.36]} at={[0, 0.16, 0]} color="#302c34" />
            <Box
              size={[0.2, 0.12, 0.05]}
              at={[0, 0.36, 0.06]}
              color="#e7b16c"
            />
            <mesh position={[0, 0.16, 0.2]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.105, 0.105, 0.08, 24]} />
              <meshStandardMaterial color="#151515" metalness={0.4} />
            </mesh>
          </group>
        }
      >
        <Prop
          dir="fair"
          model="instant-camera"
          width={0.48}
          depth={0.43}
          height={0.45}
          position={[1.02, 1.55, 0.82]}
          yaw={-2.5}
        />
      </AssetSlot>
      <Html position={[0, 1.1, 1.27]} center zIndexRange={[3, 0]}>
        <button type="button" className="ride-sign" onClick={approach}>
          Photo booth
        </button>
      </Html>
    </group>
  );
}
