// The player's current look, mirrored from the save by App so overlay panels
// (the Catwalk's outfit read and fit check) can read what they are wearing
// without props. Null until App has loaded the save.
import type { Look } from "../../../game/avatar/look.ts";
import { createStore } from "../../rooms/shared/store.ts";

/** The player's look, or null before the save is loaded; `App.tsx` writes it. */
export const ownLook = createStore<{ look: Look | null }>({ look: null });
