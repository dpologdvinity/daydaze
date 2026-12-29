// The Mermaid Cove's Siren Song session: listen to a phrase, then sing it
// back on the shells, one note longer each round.
import { playShellNote } from "../../../../audio/worldSounds.ts";
import {
  current,
  newSong,
  sing,
  type Song,
} from "../../../../game/minigames/sirenSong.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/**
 * Siren Song: the mermaids sing a phrase on the shells (listen), then you
 * sing it back (sing). Each round is one note longer; a wrong note ends
 * the song.
 */
export type Phase = "off" | "listen" | "sing" | "over";

/** The shells' colors, pink, blue, gold and violet. */
export const SHELL_COLORS = ["#ff4fb3", "#4fe3ff", "#ffd84f", "#b48cff"];

/** `?siren=hold` holds the mermaids' first note lit (for screenshots). */
const HOLD =
  typeof location !== "undefined" &&
  new URLSearchParams(location.search).get("siren") === "hold";

/** Milliseconds per note while the mermaids sing, and the pause first. */
const NOTE_MS = 650;
const LEAD_MS = 700;

interface State {
  phase: Phase;
  song: Song;
  since: number;
  lit: number;
  litUntil: number;
}

const OFF: State = {
  phase: "off",
  song: newSong(0),
  since: 0,
  /** The shell lit right now, or -1. */
  lit: -1,
  /** When the lit shell goes dark again. */
  litUntil: 0,
};

export const siren = createStore(OFF);

function listen(now: number, song: Song, keepLit = false) {
  siren.set({
    phase: "listen",
    song,
    since: now + LEAD_MS,
    ...(keepLit ? {} : { lit: -1 }),
  });
}

export function start(now: number) {
  listen(now, newSong(Math.floor(Math.random() * 1e6)));
}

export function leave() {
  siren.set(OFF);
}

/** You sing shell `shell` (0..3). */
export function singShell(now: number, shell: number) {
  const s = siren.get();
  if (s.phase !== "sing") return;
  const { song, result } = sing(s.song, shell);
  if (result === "wrong") {
    playShellNote(-1);
    award("siren-song", song.rounds);
    siren.set({ phase: "over", song, lit: -1 });
    return;
  }
  playShellNote(shell);
  siren.set({ song, lit: shell, litUntil: now + 300 });
  if (result === "round") listen(now, song, true);
}

/** The scene calls this each frame: the mermaids' phrase, note by note. */
export function tick(now: number) {
  const s = siren.get();
  if (s.phase === "sing" || s.phase === "over") {
    if (s.lit >= 0 && now > s.litUntil) siren.set({ lit: -1 });
    return;
  }
  if (s.phase !== "listen") return;
  if (now < s.since) {
    if (s.lit >= 0 && now > s.litUntil) siren.set({ lit: -1 });
    return;
  }
  const notes = current(s.song);
  const into = HOLD ? Math.min(now - s.since, NOTE_MS / 3) : now - s.since;
  const k = Math.floor(into / NOTE_MS);
  if (k >= notes.length) {
    siren.set({ phase: "sing", lit: -1 });
    return;
  }
  const on = into % NOTE_MS < NOTE_MS * 0.7;
  const lit = on ? notes[k] : -1;
  if (lit !== s.lit) {
    if (lit >= 0) playShellNote(lit);
    siren.set({ lit });
  }
}
