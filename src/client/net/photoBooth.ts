// One photo booth session per player. Only consent and pose/countdown notes
// use the room relay; each browser renders and keeps its own print.
import {
  BOOTH_POSES,
  BOOTH_TIMEOUT_MS,
  COUNTDOWN_MS,
  changedPose,
  countdownAt,
  encodeBooth,
  nearBooth,
  parseBooth,
  shutterDue,
  type BoothMessage,
  type BoothPose,
} from "../../game/photoBooth.ts";
import type { Look } from "../../game/look.ts";
import type { BodyShape } from "../../game/body.ts";
import { createStore } from "../rooms/shared/store.ts";
import { peerCard } from "./peerCard.ts";
import { onlineSession } from "./session.ts";

type Partner = { id: string; name: string; look: Look; body?: BodyShape };
type Session = {
  id: string;
  role: "solo" | "host" | "guest";
  phase: "inviting" | "invite" | "posing" | "countdown" | "done";
  partner: Partner | null;
  pose: BoothPose;
  otherPose: BoothPose;
  nextPoseAt: number;
  ready: boolean;
  otherReady: boolean;
  at: number | null;
  expires: number;
};

const firstPose = BOOTH_POSES[0].id;
export const booth = createStore<{
  near: boolean;
  open: boolean;
  visit: number;
  session: Session | null;
  note: string;
}>({ near: false, open: false, visit: 0, session: null, note: "" });

function makeSession(
  id: string,
  role: Session["role"],
  phase: Session["phase"],
  partner: Partner | null,
): Session {
  return {
    id,
    role,
    phase,
    partner,
    pose: firstPose,
    otherPose: firstPose,
    nextPoseAt: 0,
    ready: false,
    otherReady: false,
    at: null,
    expires: Date.now() + BOOTH_TIMEOUT_MS,
  };
}

function partnerOf(id: string): Partner | null {
  const net = onlineSession();
  const peer = net?.remotePlayers.get(id);
  if (
    net?.room()?.roomId !== "amusement-park" ||
    !peer?.look ||
    !peer.next ||
    !nearBooth(peer.next.x, peer.next.z) ||
    peerCard.get().mutes.includes(id)
  )
    return null;
  return { id, name: peer.name ?? "Guest", look: peer.look };
}

export function boothPartners(): Partner[] {
  return [...(onlineSession()?.remotePlayers.keys() ?? [])].flatMap((id) => {
    const peer = partnerOf(id);
    return peer ? [peer] : [];
  });
}

function send(to: string, message: BoothMessage): boolean {
  return onlineSession()?.sendGame(to, encodeBooth(message)) ?? false;
}

function update(session: Session, changes: Partial<Session>) {
  booth.set({ session: { ...session, ...changes } });
}

function resetBooth(note: string, notify: boolean) {
  const session = booth.get().session;
  if (
    notify &&
    session?.partner &&
    session.phase !== "done" &&
    !shutterDue(session.at, Date.now())
  )
    send(session.partner.id, { k: "booth-cancel", id: session.id });
  booth.set({ open: Boolean(note) && booth.get().near, session: null, note });
}

export function closeBooth(note = "", notify = true) {
  const session = booth.get().session;
  // Once the shutter fires, let this device finish filing its own print.
  if (session?.phase === "countdown" && shutterDue(session.at, Date.now()))
    return;
  resetBooth(note, notify);
}

export function leaveBoothRoom() {
  booth.set({ near: false });
  closeBooth();
}

/** Called by the physical booth as a walking player approaches or leaves. */
export function boothProximity(near: boolean) {
  if (booth.get().near === near) return;
  booth.set({ near });
  if (!near) closeBooth();
}

export function openBooth() {
  if (booth.get().near) booth.set({ open: true, note: "" });
}

/** The room activity shortcut still requires reaching the physical booth. */
export function requestBoothVisit() {
  const state = booth.get();
  if (state.near) openBooth();
  else booth.set({ visit: state.visit + 1 });
}

export function startSoloBooth() {
  if (booth.get().near && !booth.get().session)
    booth.set({
      session: makeSession(crypto.randomUUID(), "solo", "posing", null),
      note: "",
    });
}

export function inviteBooth(id: string, body: BodyShape) {
  if (!booth.get().near || booth.get().session) return;
  const partner = partnerOf(id);
  if (!partner) return;
  const session = makeSession(crypto.randomUUID(), "host", "inviting", partner);
  if (send(id, { k: "booth-invite", id: session.id, body }))
    booth.set({ session, note: "" });
  else booth.set({ note: "Your friend could not be reached." });
}

export function answerBooth(yes: boolean, body: BodyShape) {
  const session = booth.get().session;
  if (!session?.partner || session.phase !== "invite") return;
  if (!yes || !booth.get().near || !partnerOf(session.partner.id)) {
    closeBooth();
    return;
  }
  if (!send(session.partner.id, { k: "booth-accept", id: session.id, body })) {
    closeBooth("Your friend could not be reached.");
    return;
  }
  update(session, { phase: "posing", expires: Date.now() + BOOTH_TIMEOUT_MS });
}

export function chooseBoothPose(pose: BoothPose): boolean {
  const session = booth.get().session;
  if (!session || session.phase !== "posing" || session.ready) return false;
  const change = changedPose(
    session.pose,
    pose,
    Date.now(),
    session.nextPoseAt,
  );
  if (!change) return false;
  if (
    session.partner &&
    !send(session.partner.id, { k: "booth-pose", id: session.id, pose })
  ) {
    closeBooth("Your friend could not be reached.");
    return false;
  }
  update(session, change);
  return true;
}

function startCountdown(session: Session) {
  if (
    session.phase !== "posing" ||
    !session.ready ||
    (session.partner && (!session.otherReady || session.role !== "host"))
  )
    return;
  const at = countdownAt(Date.now());
  if (
    session.partner &&
    !send(session.partner.id, { k: "booth-shutter", id: session.id })
  ) {
    closeBooth("Your friend could not be reached.");
    return;
  }
  update(session, { phase: "countdown", at, expires: at + COUNTDOWN_MS });
}

export function readyBooth() {
  const session = booth.get().session;
  if (
    !session ||
    session.phase !== "posing" ||
    session.ready ||
    !booth.get().near
  )
    return;
  if (
    session.partner &&
    !send(session.partner.id, {
      k: "booth-ready",
      id: session.id,
      pose: session.pose,
      seen: session.otherPose,
    })
  ) {
    closeBooth("Your friend could not be reached.");
    return;
  }
  const ready = { ...session, ready: true };
  booth.set({ session: ready });
  startCountdown(ready);
}

export function finishBooth(id: string) {
  const session = booth.get().session;
  if (session?.id === id && session.phase === "countdown")
    update(session, { phase: "done" });
}

export function tickBooth(now: number) {
  const session = booth.get().session;
  if (!session || session.phase === "done" || shutterDue(session.at, now))
    return;
  if (
    now >= session.expires ||
    (session.partner && !partnerOf(session.partner.id))
  )
    closeBooth("The booth session ended.");
}

function receiveInvite(from: string, id: string, body: BodyShape) {
  const { near, session } = booth.get();
  if (session?.id === id && session.partner?.id === from) return;
  const partner = partnerOf(from);
  if (!near || session || !partner) {
    send(from, { k: "booth-cancel", id });
    return;
  }
  booth.set({
    open: true,
    session: makeSession(id, "guest", "invite", { ...partner, body }),
    note: "",
  });
}

function receiveBooth(from: string, message: BoothMessage) {
  if (message.k === "booth-invite") {
    receiveInvite(from, message.id, message.body);
    return;
  }
  const { near, session } = booth.get();
  if (
    !session ||
    session.id !== message.id ||
    session.partner?.id !== from ||
    session.phase === "done"
  )
    return;
  if (message.k === "booth-cancel") {
    if (!shutterDue(session.at, Date.now()))
      closeBooth("Your friend left the booth.", false);
    return;
  }
  const partner = partnerOf(from);
  if (!partner || !near) return;
  if (message.k === "booth-accept") {
    if (session.phase === "inviting")
      update(session, {
        phase: "posing",
        partner: { ...partner, body: message.body },
        expires: Date.now() + BOOTH_TIMEOUT_MS,
      });
    return;
  }
  if (session.phase !== "posing") return;
  switch (message.k) {
    case "booth-pose":
      if (message.pose !== session.otherPose)
        update(session, {
          otherPose: message.pose,
          ready: false,
          otherReady: false,
        });
      break;
    case "booth-ready":
      if (message.pose === session.otherPose && message.seen === session.pose) {
        const ready = { ...session, otherReady: true };
        booth.set({ session: ready });
        startCountdown(ready);
      }
      break;
    case "booth-shutter":
      if (session.role === "guest" && session.ready && session.otherReady) {
        const at = countdownAt(Date.now());
        update(session, { phase: "countdown", at, expires: at + COUNTDOWN_MS });
      }
      break;
  }
}

/** Listen from App, before the portrait panel has been loaded. */
export function listenForBooth(): () => void {
  const net = onlineSession();
  if (!net) return () => {};
  const offs = [
    net.on("game", ({ from, data }) => {
      const message = parseBooth(data);
      if (message) receiveBooth(from, message);
    }),
    net.on("leave", (id) => {
      const session = booth.get().session;
      if (
        session?.partner?.id === id &&
        session.phase !== "done" &&
        !shutterDue(session.at, Date.now())
      )
        closeBooth("Your friend left the booth.", false);
    }),
    net.on("status", (status) => {
      if (
        status === "closed" ||
        status === "offline" ||
        status === "reconnecting"
      ) {
        const session = booth.get().session;
        if (
          session?.partner &&
          session.phase !== "done" &&
          !shutterDue(session.at, Date.now())
        )
          closeBooth("Your friend was disconnected.", false);
      }
    }),
  ];
  return () => offs.forEach((off) => off());
}
