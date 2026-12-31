// A big screen with a title and up to three lines (a score, a clock): a dark
// frame and a glowing 2:1 face drawn on a 512 x 256 canvas texture. Used by the
// stadium, gym, gridiron and dome rooms. The texture is redrawn only when the text changes
// (see the note on `lines`).
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { canvasTex } from "./materials.ts";

/** Widest text on the 512 px face (px): fillText squeezes anything longer. */
const MAX_TEXT = 480;

/**
 * A big screen: a dark frame and a glowing face showing a title and up to
 * three lines (a score, a clock), redrawn only when they change. `accent` is
 * the CSS color of the border and the title; the first line is drawn big, the
 * others smaller. `width` is the face width in meters (its height is half). It
 * lies in the local XY plane facing +z; `children` ride on the same group.
 * `lines` may be an inline array: the redraw depends only on the text itself.
 * Each line is squeezed to fit the face width.
 */
export function Jumbotron({
  title,
  lines,
  accent,
  width = 4,
  children,
  ...rest
}: {
  title: string;
  lines: readonly string[];
  accent: string;
  width?: number;
  children?: ReactNode;
  position?: readonly [number, number, number];
  rotation?: readonly [number, number, number];
}) {
  const tex = useMemo(() => canvasTex(512, 256, () => undefined), []);
  const key = `${title}|${lines.join("|")}`;
  // the effect reads the latest props through this ref, so it reruns only when `key` changes
  const latest = useRef({ title, lines });
  useEffect(() => {
    latest.current = { title, lines };
  });
  useEffect(() => {
    const { title, lines } = latest.current;
    const canvas = tex.image;
    if (!(canvas instanceof HTMLCanvasElement)) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#06040e";
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 244);
    ctx.textAlign = "center";
    ctx.fillStyle = accent;
    ctx.font = "800 40px sans-serif";
    ctx.fillText(title, 256, 56, MAX_TEXT);
    ctx.fillStyle = "#ffffff";
    lines.slice(0, 3).forEach((line, i) => {
      ctx.font = i === 0 ? "800 64px sans-serif" : "700 34px sans-serif";
      ctx.fillText(line, 256, 132 + i * 52, MAX_TEXT);
    });
    tex.needsUpdate = true;
  }, [key, tex, accent]);
  const height = width / 2;
  return (
    <group
      position={rest.position ? [...rest.position] : [0, 0, 0]}
      rotation={rest.rotation ? [...rest.rotation] : [0, 0, 0]}
    >
      <mesh position-z={-0.06}>
        <boxGeometry args={[width + 0.25, height + 0.25, 0.1]} />
        <meshStandardMaterial color="#0a0814" roughness={0.5} />
      </mesh>
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      {children}
    </group>
  );
}
