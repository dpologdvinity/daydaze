// The rooftop telescope's shared desk state, part of `activities/stargazing`:
// the HUD panel (`SkyPanel.tsx`) and the 3D scene piece (`Telescope.tsx`) talk
// through this one store, because the panel lives over the canvas and the
// telescope inside it.
import { createStore } from "../../shared/store.ts";

/**
 * `requested`: the player asked to walk to the telescope (the scene then
 * routes her to its stand). `open`: she is at the eyepiece and the sky
 * journal is showing; the scene closes it again if she walks away. The two are
 * never meant to be true together: opening clears `requested`.
 */
export const telescopeDesk = createStore({ requested: false, open: false });
