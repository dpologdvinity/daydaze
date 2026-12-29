// City rain, wind, and thunder audio tied to the shared weather and storm
// clocks. Layers recorded city rain and thunder clips from soundFiles.ts over
// the procedural wind/hiss bed in worldSounds.ts so global mute, volume, and
// unlock match the rest of the game, with immediate fallback if a recording is
// still decoding or fails to load. Zero allocations inside useFrame.

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import {
  playCachedSound,
  preloadSounds,
  setLoop,
} from "../../../audio/soundFiles.ts";
import { STORM_LOOP_ID, STORM_SOUND_IDS } from "../../../audio/soundIds.ts";
import {
  playThunder,
  startRainLoop,
  type RainLoop,
} from "../../../audio/worldSounds.ts";
import {
  createThunderTracker,
  pollThunder,
  recordedRainLevel,
  thunderVariant,
  type ThunderTracker,
} from "../../../game/city/weather/storm.ts";
import { stormClock } from "../events/eventClocks.ts";
import { useVenue } from "../here.ts";

/**
 * Renders nothing. `rain` and `storm` (0..1) set the rain bed's level; the
 * loop and the thunder are softened while she is inside a walk-in venue
 * (`sheltered`). The rain loop starts on the first pointer or key press if the
 * browser kept the AudioContext suspended.
 */
export function StormAudio({ rain, storm }: { rain: number; storm: number }) {
  const venue = useVenue("city");
  const sheltered = venue !== "city";
  const loopRef = useRef<RainLoop | null>(null);
  const trackerRef = useRef<ThunderTracker | null>(null);
  const stormRef = useRef(storm);
  const rainRef = useRef(rain);
  const shelteredRef = useRef(sheltered);

  rainRef.current = rain;
  stormRef.current = storm;
  shelteredRef.current = sheltered;

  useEffect(() => {
    trackerRef.current = createThunderTracker(stormClock());
  }, []);

  useEffect(() => {
    const sync = () => {
      const r = rainRef.current;
      const s = stormRef.current;
      const sh = shelteredRef.current;
      if (r <= 0) {
        if (loopRef.current) {
          loopRef.current.stop();
          loopRef.current = null;
        }
        setLoop(STORM_LOOP_ID, 0);
        return;
      }
      if (!loopRef.current) {
        loopRef.current = startRainLoop();
      }
      loopRef.current?.setLevel(r, s, sh);
      setLoop(STORM_LOOP_ID, recordedRainLevel(r, s, sh));
      if (s > 0) preloadSounds(STORM_SOUND_IDS);
    };

    sync();
    if (rain <= 0) return;

    // AudioContext may start suspended until the first pointer/key gesture.
    const retry = () => {
      if (!loopRef.current) sync();
    };
    window.addEventListener("pointerdown", retry);
    window.addEventListener("keydown", retry);
    return () => {
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("keydown", retry);
    };
  }, [rain, storm, sheltered]);

  useEffect(
    () => () => {
      loopRef.current?.stop();
      loopRef.current = null;
      setLoop(STORM_LOOP_ID, 0);
    },
    [],
  );

  // Sync thunder to the exact clock window of lightning flashes without per-frame allocation.
  useFrame(() => {
    if (stormRef.current <= 0) return;
    const tracker = trackerRef.current;
    if (!tracker) return;
    const strength = pollThunder(tracker, stormClock());
    if (strength <= 0) return;
    const scale = shelteredRef.current ? 0.55 : 1;
    const gain = strength * stormRef.current * scale;
    const clip = STORM_SOUND_IDS[thunderVariant(strength)];
    // Subtle pitch offset by strength keeps repeated strikes from sounding identical.
    if (!playCachedSound(clip, gain, 0.94 + (strength - 0.55) * 0.2)) {
      playThunder(gain);
    }
  });

  return null;
}
