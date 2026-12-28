// The rooftop panel requests the physical observing station in the scene.
import { createStore } from "../../shared/store.ts";

export const telescopeDesk = createStore({ requested: false, open: false });
