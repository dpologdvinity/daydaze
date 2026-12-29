// Shared photo booth state for the Amusement Park booth: whether you are near
// it, the panel and shortcut flags, and the current session. The invite,
// pose and countdown handshake that changes it is `photoBooth.ts`; the booth
// UI and 3D prop read it from here. Types only plus two small openers.
import type { BoothPose } from "../../game/avatar/photoBooth.ts";
import type { Look } from "../../game/avatar/look.ts";
import type { BodyShape } from "../../game/avatar/body.ts";
import { createStore } from "../rooms/shared/store.ts";

/** A player's look plus body shape, as shown in the booth. Frozen (deep
 * copied) when a session starts so a wardrobe change cannot desync prints. */
export type Appearance = {
  look: Look;
  body: BodyShape;
};
/** The other player in a two-person booth session. */
export type Partner = {
  id: string;
  name: string;
  look: Look;
  /** Arrives with their invite or accept message; absent until then. */
  body?: BodyShape;
};
/**
 * One booth session. Phases run inviting/invite -> posing -> countdown ->
 * done; `expires` (ms clock) drops a stalled invite.
 */
export type Session = {
  /** Random per session; scopes every relay message to this session. */
  id: string;
  /** Solo has no partner; the host sent the invite, the guest got it. */
  role: "solo" | "host" | "guest";
  /** "inviting" is the host waiting, "invite" the guest being asked. */
  phase: "inviting" | "invite" | "posing" | "countdown" | "done";
  partner: Partner | null;
  /** Your frozen appearance (set at invite or accept time). */
  self?: Appearance;
  /** Your pose, and the one your partner last chose (shown to you). */
  pose: BoothPose;
  otherPose: BoothPose;
  /** Earliest time (ms clock) you may change pose again. */
  nextPoseAt: number;
  /** Each side's consent to the current pair of poses; any pose change
   * clears both. */
  ready: boolean;
  otherReady: boolean;
  /** When the shutter fires (ms clock, this device); null before countdown. */
  at: number | null;
  /** When (ms clock) a stalled session is dropped. */
  expires: number;
};

/** Booth UI state: near the booth, panel open, shortcut visits (a counter the
 * booth watches to walk you over), session, and a status note. */
export const booth = createStore<{
  near: boolean;
  open: boolean;
  visit: number;
  session: Session | null;
  note: string;
}>({ near: false, open: false, visit: 0, session: null, note: "" });

/** Open the booth panel, only when the player is at the booth. */
export function openBooth() {
  if (booth.get().near) booth.set({ open: true, note: "" });
}

/** The room activity shortcut still requires reaching the physical booth. */
export function requestBoothVisit() {
  const state = booth.get();
  if (state.near) openBooth();
  else booth.set({ visit: state.visit + 1 });
}
