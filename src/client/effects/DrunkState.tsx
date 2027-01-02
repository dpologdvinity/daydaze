// The per-frame driver for buzz and high: decays them, publishes the look the
// doll and `DrunkPost` read, and mirrors it onto canvas data attributes.
// Mounted inside the R3F canvas by the world; the meters live in `./drunk.ts`
// and `./high.ts`, the curves in `src/game/effects/`. Renders nothing.
import { ADULT_OK } from "../adult.ts";
import { isMusicRoom } from "../../game/venues/nightlife/musicRooms.ts";
import type { RoomId } from "../../game/rooms.ts";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import {
  intensityFactor,
  visualParams,
  type Intensity,
} from "../../game/effects/buzz.ts";
import {
  dryMouthHint,
  highParams,
  mollyHeatHint,
  mollyWaterHint,
  panicHint,
  softParanoia as calcSoftParanoia,
  strongest,
  SUBSTANCES,
  type Phase,
  type Substance,
} from "../../game/effects/substances.ts";
import { writeRush } from "../../game/effects/rush.ts";
import {
  setPhantomSirenLevel,
  stopPhantomSiren,
} from "../../audio/phantomSiren.ts";
import { wantedHud } from "../world/heat.ts";
import { liveRush, resetLiveRush } from "./rush.ts";
import {
  ageHigh,
  dosesOnboard,
  getMeters,
  liveHigh,
  liveParanoia,
  onHighChange,
} from "./high.ts";
import { setAmbienceDuck } from "../../audio/soundFiles.ts";
import { showToast } from "../food/store.ts";
import { getSharedAudioBus } from "../../audio/audioBus.ts";
import { useReducedMotion } from "../motion.ts";
import {
  ageBuzz,
  getBuzz,
  getHangover,
  liveDrunk,
  onBuzzChange,
} from "./drunk.ts";

/**
 * Ages the buzz and high meters, works out this frame's drunk and high looks and
 * publishes them (`liveDrunk`, `liveHigh`) to the doll and the post pass. Always
 * mounted, so `data-buzz` and `data-sway` read on every quality tier. Writes the
 * canvas attributes only when they change.
 *
 * Props: `intensity` is the player's effect-strength setting; `room` (when in a
 * room) gates the music-room audio lift and the dance-floor molly hints;
 * `highAudio` turns that audio lift off; `softParanoia` enables the opt-in
 * soft paranoia effect at strong weed doses; `mood` is the doll's mood ("dance"
 * counts as dancing for the molly heat hint).
 */
export function DrunkState({
  intensity,
  room,
  highAudio = true,
  softParanoia = false,
  mood,
}: {
  intensity: Intensity;
  room?: RoomId;
  highAudio?: boolean;
  softParanoia?: boolean;
  mood?: string;
}) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const calm = useReducedMotion();
  // what `data-buzz` / `data-sway` last showed (buzz -1 forces the first write)
  const shown = useRef({ buzz: -1, calm, intensity });
  // last levels sent to the audio bus, so it is called only on a change
  const acidHeard = useRef(0);
  const highHeard = useRef(0);
  const ambientDuck = useRef(1);
  const shownParanoia = useRef(-1);
  const shownRush = useRef({ timescale: -1, overload: -1 });
  // last frame's weed phase and level: the hint rules fire on a transition
  const weedPhase = useRef<Phase | null>(null);
  const weedLevel = useRef(0);
  // last frame's molly phase, and whether she was dancing at the peak
  const mollyPhase = useRef<Phase | null>(null);
  const mollyDancingPeak = useRef(false);

  // a drink or dose changes the meters while the scene may be idle (on-demand
  // frameloop), so ask for a frame
  useEffect(() => onBuzzChange(() => invalidate()), [invalidate]);
  useEffect(() => onHighChange(() => invalidate()), [invalidate]);
  // leaving the scene drops the music-room audio lift
  useEffect(() => {
    return () => {
      getSharedAudioBus().setHighLevel(0);
      setAmbienceDuck(1);
      liveParanoia.intensity = 0;
      liveParanoia.ambientGain = 1;
      liveParanoia.glanceChance = 0;
      stopPhantomSiren();
      resetLiveRush();
    };
  }, []);
  // what the canvas attributes last showed: each meter at two decimals
  const shownHigh = useRef({
    levels: {
      high: -1,
      trip: -1,
      acid: -1,
      molly: -1,
      cocaine: -1,
    } satisfies Record<Substance, number>,
    under: "",
    doses: -1,
  });

  useFrame((state, dt) => {
    ageBuzz(dt);
    const buzz = getBuzz();
    const look = visualParams(buzz, intensity, calm, getHangover());
    liveDrunk.sway = look.sway;
    liveDrunk.wobble = look.wobble;
    liveDrunk.warm = look.warm;
    liveDrunk.edge = look.edge;
    liveDrunk.ghost = look.ghost;
    liveDrunk.glare = look.glare;
    ageHigh(dt);
    const meters = getMeters();
    // the filter eases itself; skip the call while the level hasn't moved
    if (meters.acid.level !== acidHeard.current) {
      acidHeard.current = meters.acid.level;
      getSharedAudioBus().setAcidLevel(acidHeard.current);
    }
    // High audio lift: subtle reverb bloom / low-pass filter in music rooms when enabled (18+ only)
    const effectiveHigh =
      ADULT_OK && highAudio && room && isMusicRoom(room)
        ? meters.high.level
        : 0;
    if (effectiveHigh !== highHeard.current) {
      highHeard.current = effectiveHigh;
      getSharedAudioBus().setHighLevel(highHeard.current);
    }
    const para = calcSoftParanoia(meters, ADULT_OK && softParanoia, calm);
    liveParanoia.intensity = para.intensity;
    liveParanoia.ambientGain = para.ambientGain;
    liveParanoia.glanceChance = para.glanceChance;
    const roundedDuck = Math.round(para.ambientGain * 100) / 100;
    if (roundedDuck !== ambientDuck.current) {
      ambientDuck.current = roundedDuck;
      setAmbienceDuck(roundedDuck);
    }
    const roundedPara = Math.round(para.intensity * 100) / 100;
    if (roundedPara !== shownParanoia.current) {
      shownParanoia.current = roundedPara;
      gl.domElement.dataset.paranoia = roundedPara.toFixed(2);
    }
    const hint = dryMouthHint(weedPhase.current, meters);
    weedPhase.current = meters.high.phase;
    if (hint) showToast(hint);
    const panic = panicHint(weedLevel.current, meters);
    weedLevel.current = meters.high.level;
    if (panic) showToast(panic);

    if (ADULT_OK) {
      const inMusic = Boolean(room && isMusicRoom(room));
      const isDancing = mood === "dance" || inMusic;
      const water = mollyWaterHint(
        mollyPhase.current,
        meters,
        inMusic || mood === "dance",
      );
      mollyPhase.current = meters.molly.phase;
      if (water) showToast(water);

      const heat = mollyHeatHint(mollyDancingPeak.current, meters, isDancing);
      mollyDancingPeak.current = meters.molly.phase === "peak" && isDancing;
      if (heat) showToast(heat);
    }
    // the screen look for the high, written into the shared object `DrunkPost` reads
    const lifted = highParams(meters, intensityFactor(intensity), calm);
    liveHigh.glow = lifted.glow;
    liveHigh.hue = lifted.hue;
    liveHigh.breathe = lifted.breathe;
    liveHigh.drift = lifted.drift;
    liveHigh.radiance = lifted.radiance;
    liveHigh.geometry = lifted.geometry;
    liveHigh.tracer = lifted.tracer;
    liveHigh.wiggle = lifted.wiggle;
    // chemical rush physics/perception state (18+ only; neutral when sober or 13+)
    writeRush(
      meters,
      wantedHud.get().stars,
      ADULT_OK ? intensityFactor(intensity) : 0,
      calm,
      liveRush,
    );
    setPhantomSirenLevel(liveRush.sirenLevel, state.clock.elapsedTime);
    const ts = Math.round(liveRush.timescale * 100) / 100;
    const ov = Math.round(liveRush.overload * 100) / 100;
    if (
      ts !== shownRush.current.timescale ||
      ov !== shownRush.current.overload
    ) {
      shownRush.current.timescale = ts;
      shownRush.current.overload = ov;
      gl.domElement.dataset.rush = ts.toFixed(2);
      gl.domElement.dataset.overload = ov.toFixed(2);
    }
    // read by tests: two decimals, so the canvas attributes change a few
    // times a second; `under` is the substance her body shows ("" sober)
    const was = shownHigh.current;
    const under = strongest(meters) ?? "";
    const doses = dosesOnboard();
    let dirty = under !== was.under || doses !== was.doses;
    for (const sub of SUBSTANCES) {
      const level = Math.round(meters[sub].level * 100) / 100;
      if (level !== was.levels[sub]) {
        was.levels[sub] = level;
        dirty = true;
      }
    }
    if (dirty) {
      was.under = under;
      was.doses = doses;
      for (const sub of SUBSTANCES)
        gl.domElement.dataset[sub] = was.levels[sub].toFixed(2);
      gl.domElement.dataset.under = under;
      gl.domElement.dataset.doses = String(doses);
    }
    const seen = shown.current;
    if (
      buzz !== seen.buzz ||
      calm !== seen.calm ||
      intensity !== seen.intensity
    ) {
      seen.buzz = buzz;
      seen.calm = calm;
      seen.intensity = intensity;
      gl.domElement.dataset.buzz = buzz.toFixed(2);
      gl.domElement.dataset.sway = String(look.sway);
    }
  });

  return null;
}
