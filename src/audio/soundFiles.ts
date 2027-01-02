// Lazy file playback through the shared SFX bus; no requests before unlock.
import { getSharedAudioBus } from "./audioBus.ts";
import { AMBIENCE_IDS, isMusicBed, type AmbienceId } from "./ambience.ts";
import {
  soundFileFormats,
  type STORM_LOOP_ID,
  type STREET_LOOP_IDS,
  type OneShotId,
} from "./soundIds.ts";
export type { OneShotId } from "./soundIds.ts";

/** Decode promises by id, so concurrent callers share one fetch. */
const buffers = new Map<string, Promise<AudioBuffer>>();
/** Buffers already decoded, for sounds that must start this instant (steps). */
const decoded = new Map<string, AudioBuffer>();
/** Files that would not load or decode (no Ogg Opus in this browser, say):
 * never fetched again this session; their places keep the synthesized bed. */
const failed = new Set<string>();
/** Fetches and decodes one file; throws on a non-2xx status. */
const decode = async (url: string, ctx: AudioContext) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return ctx.decodeAudioData(await r.arrayBuffer());
};
/** Loads `id` once: tries the preferred format, then the fallback, caching
 * the buffer. A file that fails both is marked failed for the session. */
async function load(id: string, ctx: AudioContext): Promise<AudioBuffer> {
  if (failed.has(id)) throw new Error(`Audio ${id} is unavailable`);
  let promise = buffers.get(id);
  if (!promise) {
    const base = `${import.meta.env?.BASE_URL ?? "/"}audio/${id}`;
    const [preferred, fallback] = soundFileFormats(id);
    promise = decode(`${base}.${preferred}`, ctx)
      .catch(() => decode(`${base}.${fallback}`, ctx))
      .then((buffer) => {
        decoded.set(id, buffer);
        return buffer;
      });
    buffers.set(id, promise);
    promise.catch(() => {
      buffers.delete(id);
      failed.add(id);
    });
  }
  return promise;
}
/** Looped ambience files now playing, by id, along with their base gain. */
const active = new Map<
  AmbienceId,
  { source: AudioBufferSourceNode; gain: GainNode; level: number }
>();
/** Multiplier applied to non-music ambience loops (e.g. soft paranoia dip). */
let ambienceDuck = 1;
const effectiveLevel = (id: AmbienceId, level: number) =>
  isMusicBed(id) ? level : level * ambienceDuck;
/** Bumped on every setFileAmbience call; a slower earlier call sees a newer
 * token and abandons its work instead of overriding the latest levels. */
let generation = 0;
/** Smoothly scales non-music ambience loops by `gain` (clamped to 0..1) without
 * disturbing music beds. Used for opt-in soft paranoia at strong weed doses. */
export function setAmbienceDuck(gain: number): void {
  const next = Number.isFinite(gain) ? Math.min(1, Math.max(0, gain)) : 1;
  if (next === ambienceDuck) return;
  ambienceDuck = next;
  const ctx = getSharedAudioBus().getContext();
  if (!ctx || ctx.state !== "running") return;
  for (const [id, node] of active) {
    if (isMusicBed(id)) continue;
    node.gain.gain.cancelScheduledValues(ctx.currentTime);
    node.gain.gain.setTargetAtTime(
      effectiveLevel(id, node.level),
      ctx.currentTime,
      0.5,
    );
  }
}
/** Ambience ids whose files failed to load or decode. */
const failedIds = (): ReadonlySet<AmbienceId> =>
  new Set(AMBIENCE_IDS.filter((id) => failed.has(id)));
/** Fades the looped files to `levels`; resolves with the ids that failed to
 * load or decode, so the caller can keep the synthesized bed for them. */
export async function setFileAmbience(
  levels: Partial<Record<AmbienceId, number>>,
): Promise<ReadonlySet<AmbienceId>> {
  const token = ++generation;
  const bus = getSharedAudioBus();
  const ctx = bus.getContext();
  const sfx = bus.getSfxDestination();
  const music = bus.getMusicDestination();
  if (ctx && ctx.state !== "running") {
    // not playing: still stop what the new levels no longer want
    for (const [id, node] of active) {
      if (levels[id]) continue;
      active.delete(id);
      try {
        node.source.stop(0);
      } catch {
        /* already stopped */
      }
    }
  }
  if (!ctx || !sfx || !music || ctx.state !== "running") return failedIds();
  for (const [id, node] of active) {
    const level = levels[id] ?? 0;
    node.level = level;
    node.gain.gain.cancelScheduledValues(ctx.currentTime);
    node.gain.gain.setTargetAtTime(
      effectiveLevel(id, level),
      ctx.currentTime,
      0.5,
    );
    if (!level) {
      node.source.stop(ctx.currentTime + 3);
      active.delete(id);
    }
  }
  await Promise.all(
    AMBIENCE_IDS.map(async (id) => {
      const level = levels[id];
      if (!level || active.has(id)) return;
      try {
        const buffer = await load(id, ctx);
        if (token !== generation || active.has(id)) return;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        source.loop = true;
        gain.gain.value = 0;
        source.connect(gain).connect(isMusicBed(id) ? music : sfx);
        gain.gain.setTargetAtTime(
          effectiveLevel(id, level),
          ctx.currentTime,
          0.5,
        );
        source.start();
        active.set(id, { source, gain, level });
      } catch {
        /* Missing audio should never interrupt the game. */
      }
    }),
  );
  return failedIds();
}

/**
 * Plays a one-shot only if it has already been decoded, else starts loading it
 * and returns false so the caller can use its synthesized version meanwhile.
 * `rate` varies the pitch (footsteps never sound the same twice).
 */
export function playCachedSound(id: OneShotId, gain = 1, rate = 1): boolean {
  const bus = getSharedAudioBus();
  const ctx = bus.getContext();
  const dest = bus.getSfxDestination();
  if (!ctx || !dest || ctx.state !== "running") return false;
  const buffer = decoded.get(id);
  if (!buffer) {
    if (!failed.has(id)) void load(id, ctx).catch(() => undefined);
    return false;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const level = ctx.createGain();
  level.gain.value = Math.max(0, Math.min(1, gain));
  source.connect(level).connect(dest);
  source.start();
  return true;
}

/** Looped world sound files, started and shaped by setLoop. */
export type LoopId =
  | "car-engine"
  | "tire-hum"
  | "fuel-pump-loop"
  | "coaster-track"
  | "skate-roll"
  | typeof STORM_LOOP_ID
  | (typeof STREET_LOOP_IDS)[number];
/** World loops (engines, pumps, rain...) now playing, by id. */
const loops = new Map<
  LoopId,
  { source: AudioBufferSourceNode; gain: GainNode }
>();
/** Loops whose file is still loading, so a second request does not start a
 * duplicate source. */
const starting = new Set<LoopId>();
/** The latest level and rate asked for, which a loop still loading starts with. */
const wanted = new Map<LoopId, { level: number; rate: number }>();

/**
 * Sets a world sound loop's `level` (0..1) and playback `rate`; level 0 fades it
 * out and stops it. The file loads on the first non-zero level.
 */
export function setLoop(id: LoopId, level: number, rate = 1): void {
  wanted.set(id, { level, rate });
  const bus = getSharedAudioBus();
  const ctx = bus.getContext();
  const dest = bus.getSfxDestination();
  const node = loops.get(id);
  // stopping never waits on the context: a loop left running while it is
  // suspended would sound again the moment it resumes
  if (level <= 0 && node) {
    loops.delete(id);
    try {
      if (ctx?.state === "running") {
        node.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
        node.source.stop(ctx.currentTime + 0.5);
      } else node.source.stop(0);
    } catch {
      /* already stopped */
    }
    return;
  }
  if (!ctx || !dest || ctx.state !== "running") return;
  if (node) {
    node.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.15);
    node.source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.15);
    return;
  }
  if (level <= 0 || starting.has(id)) return;
  starting.add(id);
  void load(id, ctx)
    .then((buffer) => {
      const want = wanted.get(id);
      if (ctx.state !== "running" || loops.has(id) || !want || want.level <= 0)
        return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = want.rate;
      gain.gain.value = want.level;
      source.connect(gain).connect(dest);
      source.start();
      loops.set(id, { source, gain });
    })
    .catch(() => undefined)
    .finally(() => starting.delete(id));
}

/** Handle to a playing one-shot: change its gain live or stop it early. */
export type SoundPlayback = {
  setGain: (gain: number) => void;
  stop: () => void;
};

/** One-shot files for ordinary game events. */
export async function playSoundFile(id: OneShotId, gain = 1): Promise<void> {
  await playControlledSoundFile(id, gain);
}

/** Spatial emitters can cancel or adjust a recording while it decodes and
 * control its playback once it has started. */
export async function playControlledSoundFile(
  id: OneShotId,
  gain: number | (() => number) = 1,
): Promise<SoundPlayback | undefined> {
  const bus = getSharedAudioBus();
  const ctx = bus.getContext();
  const dest = bus.getSfxDestination();
  if (!ctx || !dest || ctx.state !== "running") return;
  try {
    const buffer = await load(id, ctx);
    const volume = Math.max(
      0,
      Math.min(1, typeof gain === "function" ? gain() : gain),
    );
    if (ctx.state !== "running" || volume <= 0) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const level = ctx.createGain();
    level.gain.value = volume;
    source.connect(level).connect(dest);
    let ended = false;
    source.onended = () => {
      ended = true;
      source.disconnect();
      level.disconnect();
    };
    source.start();
    return {
      setGain(value) {
        if (!ended)
          level.gain.setTargetAtTime(
            Math.max(0, Math.min(1, value)),
            ctx.currentTime,
            0.1,
          );
      },
      stop() {
        if (!ended) source.stop();
      },
    };
  } catch {
    /* Missing audio should never interrupt the game. */
    return undefined;
  }
}

/** Starts fetching and decoding one-shots ahead of their first use. */
export function preloadSounds(ids: readonly OneShotId[]): void {
  const ctx = getSharedAudioBus().getContext();
  if (!ctx || ctx.state !== "running") return;
  for (const id of ids)
    if (!failed.has(id)) void load(id, ctx).catch(() => undefined);
}
