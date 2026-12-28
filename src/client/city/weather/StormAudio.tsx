// Procedural city rain, wind, and thunder audio tied to the shared weather
// and storm clocks. Routes through worldSounds.ts so global mute and unlock
// behavior match the rest of the game. Zero allocations inside useFrame.

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import {
  playThunder,
  startRainLoop,
  type RainLoop,
} from "../../../audio/worldSounds.ts";
import {
  createThunderTracker,
  pollThunder,
  type ThunderTracker,
} from "../../../game/city/weather/storm.ts";
import { stormClock } from "../events/eventClocks.ts";
import { useVenue } from "../here.ts";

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
      if (r <= 0) {
        if (loopRef.current) {
          loopRef.current.stop();
          loopRef.current = null;
        }
        return;
      }
      if (!loopRef.current) {
        loopRef.current = startRainLoop();
      }
      loopRef.current?.setLevel(r, stormRef.current, shelteredRef.current);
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
    playThunder(strength * stormRef.current * scale);
  });

  return null;
}
