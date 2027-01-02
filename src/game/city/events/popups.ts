// Shared wall-clock rotation for short public performances, merchant visits and
// dance gatherings. The existing city event scheduler consumes these windows.
import { hash } from "../hash.ts";
import type { Vec2 } from "../../core/walk.ts";

export const POPUP_KINDS = [
  "street-performer",
  "traveling-merchant",
  "popup-party",
] as const;
export type PopupKind = (typeof POPUP_KINDS)[number];

export function isPopupKind(kind: string): kind is PopupKind {
  return POPUP_KINDS.some((entry) => entry === kind);
}

/** One four-minute visit in each half-hour; each kind returns every three slots. */
export const POPUP_SLOT = 1800;
export const POPUP_LENGTH = 240;

/** Rotating sites on open Downtown Plaza paving, away from the fountain. */
type PopupSite = { where: Vec2; name: string };
const SITES: readonly [PopupSite, PopupSite, PopupSite] = [
  { where: [-36, 32], name: "west side of Downtown Plaza" },
  { where: [36, 32], name: "east side of Downtown Plaza" },
  { where: [15, 40], name: "south side of Downtown Plaza" },
];

export function popupKind(slot: number): PopupKind {
  const index = ((slot % 3) + 3) % 3;
  return index === 0
    ? POPUP_KINDS[0]
    : index === 1
      ? POPUP_KINDS[1]
      : POPUP_KINDS[2];
}

export function popupSlotFrom(kind: PopupKind, slot: number): number {
  return slot + ((POPUP_KINDS.indexOf(kind) - (slot % 3) + 3) % 3);
}

export function popupOffset(slot: number): number {
  return Math.floor(hash(slot, 2.53) * (POPUP_SLOT - POPUP_LENGTH));
}

export function popupStart(slot: number): number {
  return slot * POPUP_SLOT + popupOffset(slot);
}

export function popupSite(slot: number) {
  const index = Math.floor(hash(slot, 4.87) * SITES.length);
  return index === 0 ? SITES[0] : index === 1 ? SITES[1] : SITES[2];
}

export function nextPopupIn(kind: PopupKind, t: number): number {
  const slot = popupSlotFrom(kind, Math.floor(t / POPUP_SLOT));
  const start = popupStart(slot);
  if (t < start) return start - t;
  if (t < start + POPUP_LENGTH) return 0;
  return popupStart(slot + POPUP_KINDS.length) - t;
}
