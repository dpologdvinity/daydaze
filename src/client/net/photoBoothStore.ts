// Shared photo booth state, including its room shortcut and pending portrait.
import type { BoothPose } from "../../game/avatar/photoBooth.ts";
import type { Look } from "../../game/avatar/look.ts";
import type { BodyShape } from "../../game/avatar/body.ts";
import { createStore } from "../rooms/shared/store.ts";

export type Appearance = {
  look: Look;
  body: BodyShape;
};
export type Partner = {
  id: string;
  name: string;
  look: Look;
  body?: BodyShape;
};
export type Session = {
  id: string;
  role: "solo" | "host" | "guest";
  phase: "inviting" | "invite" | "posing" | "countdown" | "done";
  partner: Partner | null;
  self?: Appearance;
  pose: BoothPose;
  otherPose: BoothPose;
  nextPoseAt: number;
  ready: boolean;
  otherReady: boolean;
  at: number | null;
  expires: number;
};

export const booth = createStore<{
  near: boolean;
  open: boolean;
  visit: number;
  session: Session | null;
  note: string;
}>({ near: false, open: false, visit: 0, session: null, note: "" });

export function openBooth() {
  if (booth.get().near) booth.set({ open: true, note: "" });
}

/** The room activity shortcut still requires reaching the physical booth. */
export function requestBoothVisit() {
  const state = booth.get();
  if (state.near) openBooth();
  else booth.set({ visit: state.visit + 1 });
}
