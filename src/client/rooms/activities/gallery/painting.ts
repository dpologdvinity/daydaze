// The player's own painting from Gallery 44's easel: a store holding its PNG
// data URL (persisted in localStorage under PAINTING_KEY, cleaned on load and
// save) and whether the easel is open, plus a hook that turns it into a texture
// for the walls it hangs on.

import { useEffect, useState } from "react";
import * as THREE from "three";
import {
  cleanPainting,
  PAINTING_KEY,
} from "../../../../game/minigames/painting.ts";
import { createStore } from "../../shared/store.ts";

/** The saved painting from localStorage, validated by `cleanPainting`; null when there is none, it is invalid, or storage is unavailable. */
function load(): string | null {
  try {
    return cleanPainting(localStorage.getItem(PAINTING_KEY));
  } catch {
    return null;
  }
}

/** The player's painting on the open wall (a PNG data URL), and whether the
 * easel is open. */
export const painting = createStore({ url: load(), easel: false });

/** Keeps the painting; false when storage refuses it (full, or private). */
export function hang(url: string): boolean {
  const clean = cleanPainting(url);
  if (!clean) return false;
  try {
    localStorage.setItem(PAINTING_KEY, clean);
  } catch {
    return false;
  }
  painting.set({ url: clean });
  return true;
}

/** The hung painting as a texture, or null while there's none (or it's
 * still decoding). The texture is disposed when the painting changes or the
 * hook unmounts; `live` stops a late decode from setting state after that. */
export function usePaintingTexture(): THREE.Texture | null {
  const { url } = painting.use();
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!url) {
      setTex(null);
      return;
    }
    let live = true;
    const t = new THREE.TextureLoader().load(url, () => {
      if (live) setTex(t);
    });
    t.colorSpace = THREE.SRGBColorSpace;
    return () => {
      live = false;
      t.dispose();
    };
  }, [url]);
  return tex;
}
