// Original percussive backing for plaza performances, voiced with the game's
// existing drum synth. Music volume and distance gain control every note.
import { getSharedAudioBus } from "./audioBus.ts";
import { playBandEvent } from "./parkBand.ts";
import {
  performanceGain,
  type PerformanceKind,
} from "../game/city/events/popupPerformance.ts";

export class PopupRhythm {
  private master: GainNode | null = null;
  private lastBeat = Number.NEGATIVE_INFINITY;

  /** At most one sound per beat; never catch up missed audio after a stall. */
  update(kind: PerformanceKind, now: number, distance: number): void {
    const level = performanceGain(distance);
    if (this.master) this.master.gain.value = level;
    if (level <= 0) return;
    const bus = getSharedAudioBus();
    const ctx = bus.getContext();
    const dest = bus.getMusicDestination();
    if (!ctx || !dest || ctx.state !== "running") return;
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = level;
      this.master.connect(dest);
    }
    const beat = Math.floor(now * 2);
    if (beat <= this.lastBeat) return;
    this.lastBeat = beat;
    // Soft alternating drums, with the party adding a bass hit on the downbeat.
    playBandEvent(
      ctx,
      this.master,
      { beat, part: beat % 2 === 0 ? "kick" : "snare", midi: [], beats: 0 },
      ctx.currentTime,
      0.5,
    );
    if (kind === "popup-party" && beat % 4 === 0)
      playBandEvent(
        ctx,
        this.master,
        { beat, part: "bass", midi: [36], beats: 0.5 },
        ctx.currentTime,
        0.5,
      );
  }

  /** Disconnect even a ringing note immediately when the site despawns. */
  stop(): void {
    this.master?.disconnect();
    this.master = null;
    this.lastBeat = Number.NEGATIVE_INFINITY;
  }
}
