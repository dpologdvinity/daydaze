// The veil over the canvas while a room loads and compiles. It fades out and
// unmounts, and never blocks clicks.
import { useEffect, useState } from "react";
import { useSceneReady } from "../../world/ready.ts";

/** How long to keep the veil mounted after the scene is ready, in ms: covers
 * the CSS fade-out (its duration comes from the motion tokens). */
const FADE_MS = 600;

/** Covers the canvas while a room loads and compiles, then fades away and
 * unmounts, so no idle full-screen layer stays over the canvas. It sits under
 * the HUD and passes clicks through, so chat and the closet work meanwhile. */
export function LoadingVeil() {
  const ready = useSceneReady();
  // True once the fade has finished and the element is unmounted; reset when a new room starts loading.
  const [gone, setGone] = useState(false);
  // index.html paints a copy of this veil before any script runs; this one
  // now covers the same spot, so the static copy can go
  useEffect(() => document.getElementById("boot-veil")?.remove(), []);
  useEffect(() => {
    if (!ready) {
      setGone(false);
      return;
    }
    const t = setTimeout(() => setGone(true), FADE_MS);
    return () => clearTimeout(t);
  }, [ready]);
  if (gone) return null;
  return (
    <div className="loading-veil" data-ready={ready} aria-hidden={ready}>
      <p className="loading-veil-name">Daydaze</p>
      <p className="loading-veil-note" role="status">
        {ready ? "" : "Setting the scene…"}
      </p>
    </div>
  );
}
