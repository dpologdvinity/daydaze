// The collection book's open state and selected page, shared by its entry points.
import { createStore } from "../../rooms/shared/store.ts";

// Page names in tab order; the strings are also the visible tab labels.
export const COLLECTION_TABS = [
  "Album",
  "Achievements",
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

// Open flag plus current page. Any entry point (menu, pet zoo, Clay Day)
// sets `open`/`tab`; the Collections panel (`../panels/Collections.tsx`) reads
// both, sets `open` back to false on close, and leaves `tab` as the last page
// viewed (so the book reopens there unless an entry point sets another).
export const collectionsBook = createStore<{ open: boolean; tab: Tab }>({
  open: false,
  tab: "Album",
});
