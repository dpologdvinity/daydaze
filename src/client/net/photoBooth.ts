// One photo booth session per player. Only consent and pose/countdown notes
// use the room relay; each browser renders and keeps its own print.
// The rules and codec are in `src/game/avatar/photoBooth.ts`, the session
// shape in `photoBoothStore.ts`. A pair session runs invite -> accept ->
// pose/ready on both sides -> the host's shutter -> each device's own
// countdown, with every message tagged by the session id and accepted only
// from the stored partner while both stand at the booth. Clocks are never
// compared: each device counts its own 3 seconds.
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

/** The pose a session starts in. */
const firstPose = BOOTH_POSES[0].id;
// Track recently closed paired sessions so delayed duplicate invitations cannot reopen them.
// Keys are `partnerId\0sessionId`, values expiry times (bounded, see
// `rememberClosedBooth`).
const closedSessions = new Map<string, number>();

/** A deep copy, so later wardrobe edits cannot change a frozen session. */
function cloneLook(look: Look): Look {
  return structuredClone(look);
}

/** Snapshots your look and a cleaned body shape for a session. */
function freezeAppearance(look: Look, body: BodyShape): Appearance {
  return { look: cloneLook(look), body: cleanBody(body) };
}

/** A fresh session in `phase`, on the first pose, expiring after
 * `BOOTH_TIMEOUT_MS` unless something moves it on. */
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

/** `id` as a booth partner, or null unless they are in the Amusement Park,
 * have a look and a position, stand at the booth, and are not muted. Their
 * name and look come from the network, so the look is cloned before use. */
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

/** Everyone in the room who could join you in the booth right now. */
export function boothPartners(): Partner[] {
  return [...(onlineSession()?.remotePlayers.keys() ?? [])].flatMap((id) => {
    const peer = partnerOf(id);
    return peer ? [peer] : [];
  });
}

/** Sends a booth message; false when it could not be sent. */
function send(to: string, message: BoothMessage): boolean {
  return onlineSession()?.sendGame(to, encodeBooth(message)) ?? false;
}

/** Replaces the stored session with a changed copy. */
function update(session: Session, changes: Partial<Session>) {
  booth.set({ session: { ...session, ...changes } });
}

/** Ends the session: remembers a paired one as closed (so a late duplicate
 * invite is ignored), tells the partner when `notify` and the shutter has not
 * fired, and clears the store with a note (which keeps the panel open). */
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

/** Closes the session unless the shutter already fired (the print finishes
 * first). `notify` also sends the partner a cancel. */
export function closeBooth(note = "", notify = true) {
  const session = booth.get().session;
  // Once the shutter fires, let this device finish filing its own print.
  if (session?.phase === "countdown" && shutterDue(session.at, Date.now()))
    return;
  resetBooth(note, notify);
}

/** Called on leaving the room: no longer near, so the session closes. */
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

/** Starts a solo session straight into posing (needs you near, none open). */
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

/** Invites `id` to a two-person session. The session opens only if the
 * invite was sent; both appearances are frozen now. */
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

/** Answers the open invite: no, or a partner who moved away, closes it;
 * yes sends your accepted body shape and moves to posing. */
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

/** Picks a pose (rate limited by `changedPose`) and tells the partner, which
 * clears both sides' readiness. True when the pose changed. */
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

/** Starts the countdown once everyone is ready. Only the host (or a solo
 * player) starts it; the guest starts on the host's `booth-shutter`. */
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

/** Marks yourself ready on the current pose pair and tells the partner, who
 * accepts it only if both of you still see the same poses. */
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

/** Called when the print for session `id` is filed: the session is done. */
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

/** Called each frame/tick: closes a session that timed out or whose partner
 * left the booth. Ignored once the shutter is due so the print finishes. */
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

/** An incoming `booth-invite`: opens the guest's invite panel, or declines
 * (and remembers it) when you are busy, away from the booth, or the sender
 * is not at the booth. A repeat of a closed or current session is ignored. */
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

/** Routes one validated booth message. Everything but an invite must carry
 * the current session id from the stored partner, with both standing at the
 * booth; anything else is dropped. */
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

/** Listens for booth messages while the booth panel host is mounted.
 * `getAppearance` supplies your current look and body for a guest's frozen
 * copy. Closes a paired session when the partner leaves or the connection
 * drops (the shutter excepted). Returns the unsubscribe; it does not close an
 * open session. */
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
