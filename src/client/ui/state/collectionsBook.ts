// The collection book's open state and selected page, shared by its entry points.
import { createStore } from "../../rooms/shared/store.ts";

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
