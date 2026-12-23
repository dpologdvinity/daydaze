// The photo button's snapshot: the overlay bumps a counter and the scene takes
// the picture, tagged with the place's name.
import { playSoundFile } from "../../audio/soundFiles.ts";
import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { photoCaption, photoFileName } from "../../game/photo.ts";
import { keepSnap } from "../albumSnaps.ts";
import { createStore } from "../rooms/shared/store.ts";

/** A pending snapshot: the overlay's button bumps `n`, the scene takes it. */
export const photoRequest = createStore({ n: 0, place: "" });

export function takePhoto(place: string) {
  void playSoundFile("camera");
  photoRequest.set({ n: photoRequest.get().n + 1, place });
}

/**
 * Takes the requested snapshot: renders the view once more, frames it like
 * an instant photo with the place and date underneath, saves it, and files a
 * small copy in the album.
 * shortcut: the re-render skips the high tier's post effects (bloom); render
 * through the composer if photos should glow like the live view.
 */
export function Photo() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const { n, place } = photoRequest.use();
  useEffect(() => {
    if (n === 0) return;
    gl.render(scene, camera);
    const print = filePhoto(gl.domElement, place, new Date());
    if (print) downloadPhoto(print);
  }, [n, place, gl, scene, camera]);
  return null;
}

/** The full-size print, plus whether its thumbnail survived storage. */
export type PhotoPrint = { src: string; filename: string; saved: boolean };

/** Frame a rendered canvas as an instant print and file its thumbnail. */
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

export function downloadPhoto(print: PhotoPrint) {
  const a = document.createElement("a");
  a.href = print.src;
  a.download = print.filename;
  a.click();
}
