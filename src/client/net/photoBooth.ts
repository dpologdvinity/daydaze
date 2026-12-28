// One photo booth session per player. Only consent and pose/countdown notes
// use the room relay; each browser renders and keeps its own print.
import {
  BOOTH_POSES,
  BOOTH_TIMEOUT_MS,
  COUNTDOWN_MS,
  changedPose,
  countdownAt,
  encodeBooth,
  isClosedBooth,
  nearBooth,
  parseBooth,
  rememberClosedBooth,
  shutterDue,
  type BoothMessage,
  type BoothPose,
} from "../../game/avatar/photoBooth.ts";
import { cleanBody, type BodyShape } from "../../game/avatar/body.ts";
import type { Look } from "../../game/avatar/look.ts";
import {
  booth,
  type Appearance,
  type Partner,
  type Session,
} from "./photoBoothStore.ts";
import { peerCard } from "./peerCard.ts";
import { onlineSession } from "./session.ts";

const firstPose = BOOTH_POSES[0].id;
// Track recently closed paired sessions so delayed duplicate invitations cannot reopen them.
const closedSessions = new Map<string, number>();

function cloneLook(look: Look): Look {
  return structuredClone(look);
}

function freezeAppearance(look: Look, body: BodyShape): Appearance {
  return { look: cloneLook(look), body: cleanBody(body) };
}

function makeSession(
  id: string,
  role: Session["role"],
  phase: Session["phase"],
  partner: Partner | null,
  self?: Appearance,
): Session {
  return {
    id,
    role,
    phase,
    partner,
    ...(self ? { self } : {}),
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
  if (session?.partner) {
    rememberClosedBooth(
      closedSessions,
      session.partner.id,
      session.id,
      Date.now(),
    );
  }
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

export function startSoloBooth(look: Look, body: BodyShape) {
  if (booth.get().near && !booth.get().session)
    booth.set({
      session: makeSession(
        crypto.randomUUID(),
        "solo",
        "posing",
        null,
        freezeAppearance(look, body),
      ),
      note: "",
    });
}

export function inviteBooth(id: string, look: Look, body: BodyShape) {
  if (!booth.get().near || booth.get().session) return;
  const partner = partnerOf(id);
  if (!partner) return;
  // Freeze both local and partner appearances at invite time so a dressing-room
  // change during the invitation cannot make the host and guest prints disagree.
  const self = freezeAppearance(look, body);
  const frozenPartner: Partner = { ...partner, look: cloneLook(partner.look) };
  const session = makeSession(
    crypto.randomUUID(),
    "host",
    "inviting",
    frozenPartner,
    self,
  );
  if (send(id, { k: "booth-invite", id: session.id, body: self.body }))
    booth.set({ session, note: "" });
  else booth.set({ note: "Your friend could not be reached." });
}

export function answerBooth(yes: boolean, look: Look, body: BodyShape) {
  const session = booth.get().session;
  if (!session?.partner || session.phase !== "invite") return;
  if (!yes || !booth.get().near || !partnerOf(session.partner.id)) {
    closeBooth();
    return;
  }
  const self = session.self ?? freezeAppearance(look, body);
  if (
    !send(session.partner.id, {
      k: "booth-accept",
      id: session.id,
      body: self.body,
    })
  ) {
    closeBooth("Your friend could not be reached.");
    return;
  }
  update(session, {
    phase: "posing",
    self,
    expires: Date.now() + BOOTH_TIMEOUT_MS,
  });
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
  if (session?.id === id && session.phase === "countdown") {
    if (session.partner) {
      rememberClosedBooth(
        closedSessions,
        session.partner.id,
        session.id,
        Date.now(),
      );
    }
    update(session, { phase: "done" });
  }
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

function receiveInvite(
  from: string,
  id: string,
  body: BodyShape,
  getAppearance?: () => Appearance,
) {
  const now = Date.now();
  if (isClosedBooth(closedSessions, from, id, now)) return;
  const { near, session } = booth.get();
  if (session?.id === id && session.partner?.id === from) return;
  const partner = partnerOf(from);
  if (!near || session || !partner) {
    rememberClosedBooth(closedSessions, from, id, now);
    send(from, { k: "booth-cancel", id });
    return;
  }
  const current = getAppearance?.();
  const self = current
    ? freezeAppearance(current.look, current.body)
    : undefined;
  booth.set({
    open: true,
    session: makeSession(
      id,
      "guest",
      "invite",
      {
        ...partner,
        look: cloneLook(partner.look),
        body: cleanBody(body),
      },
      self,
    ),
    note: "",
  });
}

function receiveBooth(
  from: string,
  message: BoothMessage,
  getAppearance?: () => Appearance,
) {
  if (message.k === "booth-invite") {
    receiveInvite(from, message.id, message.body, getAppearance);
    return;
  }
  const { near, session } = booth.get();
  if (
    !session ||
    !session.partner ||
    session.id !== message.id ||
    session.partner.id !== from ||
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
        // Keep the partner look frozen from invite time; only add the accepted body shape.
        partner: { ...session.partner, body: cleanBody(message.body) },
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

/** Listen while the midway booth panel host is mounted, before a portrait is opened. */
export function listenForBooth(getAppearance?: () => Appearance): () => void {
  const net = onlineSession();
  if (!net) return () => {};
  const offs = [
    net.on("game", ({ from, data }) => {
      const message = parseBooth(data);
      if (message) receiveBooth(from, message, getAppearance);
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
