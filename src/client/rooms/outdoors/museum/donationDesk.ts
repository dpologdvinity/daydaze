// App owns donations; the museum's panel and display share the current save.
import type { SaveV1 } from "../../../../game/save.ts";
import { createStore } from "../../shared/store.ts";

export const donationDesk = createStore<{
  save: SaveV1 | null;
  donate: ((id: string) => void) | null;
}>({ save: null, donate: null });
