// Collections navigation stays available before the journal panel loads.
import { createStore } from "../rooms/shared/store.ts";

/** Whether the book is open: the game menu opens it (GameMenu.tsx). */
export const COLLECTION_TABS = [
  "Album",
  "Sets",
  "Stickers",
  "Fishing",
  "Crops",
  "Pets",
  "Recipes",
  "Crafts",
  "City finds",
] as const;
type Tab = (typeof COLLECTION_TABS)[number];

export const collectionsBook = createStore<{ open: boolean; tab: Tab }>({
  open: false,
  tab: "Album",
});
