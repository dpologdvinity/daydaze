// Shared display sizes and model stems for collectible props: which hobby model
// (a file stem in `public/models/hobbies/`, before the `-low|-medium|-high`
// suffix) shows each city find, and how big it is drawn. Read by `HobbyProp`.
import type { FindName } from "../../../game/city/events/finds.ts";

/** Each model's fit-cube side in meters (the model scales uniformly inside it). */
export const HOBBY_MODEL_SIZE = {
  token: 0.16,
  fossil: 0.22,
  pin: 0.15,
  button: 0.14,
  charm: 0.16,
  camera: 0.2,
  stamps: 0.18,
  postcard: 0.24,
  basket: 0.38,
  "tea-cup": 0.12,
  pot: 0.28,
  "cutting-board": 0.38,
  bobber: 0.1,
  reel: 0.22,
  "moon-pin": 0.15,
  "bicycle-pin": 0.15,
  "star-charm": 0.16,
  "bell-charm": 0.16,
  "silver-token": 0.16,
  "copper-token": 0.16,
  "leaf-fossil": 0.22,
  "shell-fossil": 0.22,
  "pearl-button": 0.14,
  "flower-button": 0.14,
  "street-lamp": 0.2,
  "city-postcard": 0.24,
  "friend-postcard": 0.24,
  "travel-stamp": 0.18,
  "garden-stamp": 0.18,
  "festival-stamp": 0.18,
};

export type HobbyModel = keyof typeof HOBBY_MODEL_SIZE;
/** The model that shows each named find (a find without art has no entry). */
export const FIND_MODELS: Record<FindName, HobbyModel> = {
  "Sunburst pin": "pin",
  "Bicycle pin": "bicycle-pin",
  "Moon pin": "moon-pin",
  "Skyline postcard": "city-postcard",
  "Street scene postcard": "postcard",
  "Sunset postcard": "friend-postcard",
  "Lucky star charm": "star-charm",
  "Glass heart charm": "charm",
  "Tiny bell charm": "bell-charm",
  "Brass arcade token": "token",
  "Silver keepsake token": "silver-token",
  "Copper commemorative token": "copper-token",
  "Shell imprint": "shell-fossil",
  "Leaf fossil": "leaf-fossil",
  "Spiral fossil": "fossil",
  "Pearl button": "pearl-button",
  "Enamel button": "button",
  "Flower button": "flower-button",
  "Miniature street lamp": "street-lamp",
  "Miniature camera": "camera",
  "Miniature teacup": "tea-cup",
  "Garden stamp": "garden-stamp",
  "Festival stamp": "festival-stamp",
  "Travel stamp": "travel-stamp",
};
