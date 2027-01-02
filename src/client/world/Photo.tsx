// The photo button's snapshot: the overlay bumps a counter and the scene takes
// the picture, tagged with the place's name.
import { useThree } from "@react-three/fiber";
import { Vector3 } from "three";
import { useEffect } from "react";
import { photoCaption, photoFileName } from "../../game/photo/photo.ts";
import { keepSnap } from "../albumSnaps.ts";
import { photoRequest } from "./photoRequest.ts";

/** The newest request number already taken, so a re-render never repeats a shot. */
let capturedRequest = 0;

/**
 * Takes the requested snapshot: renders the view once more, frames it like
 * an instant photo with the place and date underneath, downloads it, and
 * files a small copy in the album. Renders nothing itself.
 * shortcut: the re-render skips the high tier's post effects (bloom); render
 * through the composer if photos should glow like the live view.
 */
export function Photo() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const { n, place, complete } = photoRequest.use();
  useEffect(() => {
    if (n <= capturedRequest) return;
    capturedRequest = n;
    if (photoRequest.get().n === n) photoRequest.set({ complete: null });
    gl.render(scene, camera);
    const print = filePhoto(gl.domElement, place, new Date());
    if (print) {
      downloadPhoto(print);
      complete?.({
        visible: (at, objectName) => {
          if (objectName && !scene.getObjectByName(objectName)?.visible)
            return false;
          const point = new Vector3(...at).project(camera);
          return (
            Math.abs(point.x) <= 1 &&
            Math.abs(point.y) <= 1 &&
            Math.abs(point.z) <= 1
          );
        },
      });
    }
  }, [n, place, complete, gl, scene, camera]);
  return null;
}

/** The full-size print, plus whether its thumbnail survived storage. */
export type PhotoPrint = { src: string; filename: string; saved: boolean };

/**
 * Frames a rendered canvas as an instant print (white border, caption and a
 * "daydaze" mark in the footer) and files a JPEG thumbnail in the album: 480 px
 * wide for a booth shot (`id` given), else 240. Null when no 2D context.
 */
export function filePhoto(
  shot: HTMLCanvasElement,
  place: string,
  at: Date,
  id?: string,
): PhotoPrint | null {
  const pad = Math.round(shot.width * 0.03);
  const foot = Math.round(shot.width * 0.09);
  const out = document.createElement("canvas");
  out.width = shot.width + pad * 2;
  out.height = shot.height + pad + foot;
  const ctx = out.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fffaf4";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(shot, pad, pad);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#3a2a3a";
  ctx.font = `italic ${Math.round(foot * 0.34)}px Georgia, serif`;
  ctx.fillText(
    photoCaption(place, at),
    pad,
    shot.height + pad + foot / 2,
    out.width * 0.76,
  );
  ctx.textAlign = "right";
  ctx.fillStyle = "#ff2f9a";
  ctx.font = `bold ${Math.round(foot * 0.3)}px sans-serif`;
  ctx.fillText("daydaze", out.width - pad, shot.height + pad + foot / 2);
  const thumb = document.createElement("canvas");
  thumb.width = id ? 480 : 240;
  thumb.height = Math.round((out.height / out.width) * thumb.width);
  thumb.getContext("2d")?.drawImage(out, 0, 0, thumb.width, thumb.height);
  const saved = keepSnap({
    src: thumb.toDataURL("image/jpeg", 0.78),
    place,
    at: at.getTime(),
    ...(id ? { id } : {}),
  });
  return {
    src: out.toDataURL("image/png"),
    filename: photoFileName(place, at),
    saved,
  };
}

/** Saves the print through a temporary link click (the browser's download). */
export function downloadPhoto(print: PhotoPrint) {
  const a = document.createElement("a");
  a.href = print.src;
  a.download = print.filename;
  a.click();
}
