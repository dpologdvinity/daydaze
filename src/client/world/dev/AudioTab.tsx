// Dev panel Audio tab: shared AudioBus mixer controls (master volume,
// master/music/SFX mutes, unlock button) and a procedural Web Audio SFX test
// board using existing world and cold sound helpers. Development only.
import { useState } from "react";
import { getSharedAudioBus } from "../../../audio/audioBus.ts";
import {
  playCough,
  playNoseBlow,
  playSneeze,
  playSneezeBuildUp,
  playSniffle,
} from "../../../audio/coldSounds.ts";
import {
  playCanDrop,
  playCheer,
  playChime,
  playChop,
  playClick,
  playCrashBoom,
  playCreak,
  playDoorThunk,
  playFanfare,
  playFireworkBoom,
  playGong,
  playHorn,
  playPurr,
  playScreech,
  playSizzle,
  playSplash,
  playStep,
  playStinger,
  playThump,
  playWhoosh,
  playZap,
  unlockAudio,
} from "../../../audio/worldSounds.ts";
import { coldDesk } from "../cold.ts";
import { Section, SliderRow } from "./widgets.tsx";

/** One test button: a label and the sound it plays. */
type SfxButton = {
  label: string;
  play: () => void;
};

/** Procedural world sounds (src/audio/worldSounds.ts) with sample arguments (volume 0 to 1). */
const WORLD_SFX: readonly SfxButton[] = [
  { label: "Click", play: () => playClick() },
  { label: "Step (hard)", play: () => playStep("hard") },
  { label: "Step (grass)", play: () => playStep("grass") },
  { label: "Door thunk", play: () => playDoorThunk() },
  { label: "Car horn", play: () => playHorn() },
  { label: "Tire screech", play: () => playScreech(0.6) },
  { label: "Chime", play: () => playChime(1) },
  { label: "Fanfare", play: () => playFanfare(1) },
  { label: "Splash", play: () => playSplash(1) },
  { label: "Thump", play: () => playThump(1) },
  { label: "Cheer", play: () => playCheer(1) },
  { label: "Whoosh", play: () => playWhoosh() },
  { label: "Gong", play: () => playGong() },
  { label: "Stinger", play: () => playStinger() },
  { label: "Creak", play: () => playCreak() },
  { label: "Zap", play: () => playZap() },
  { label: "Can drop", play: () => playCanDrop() },
  { label: "Purr", play: () => playPurr(0.8) },
  { label: "Sizzle", play: () => playSizzle() },
  { label: "Chop", play: () => playChop() },
  { label: "Crash boom", play: () => playCrashBoom(1) },
  { label: "Firework", play: () => playFireworkBoom(1) },
];

/** The cold sounds, played at distance 0 in the player's own voice bank (`coldDesk.isFemale`). */
const COLD_SFX: readonly SfxButton[] = [
  { label: "Sneeze", play: () => playSneeze(0, coldDesk.isFemale) },
  { label: "Build-up", play: () => playSneezeBuildUp(0) },
  { label: "Cough mild", play: () => playCough(false, 0, coldDesk.isFemale) },
  { label: "Cough bad", play: () => playCough(true, 0, coldDesk.isFemale) },
  { label: "Sniffle", play: () => playSniffle(0) },
  { label: "Nose blow", play: () => playNoseBlow(0) },
];

/** The Audio tab: the shared mixer, an unlock button and the sound test boards. */
export function AudioTab() {
  const bus = getSharedAudioBus();
  const [volume, setVolume] = useState(() => bus.getMasterVolume());
  const [masterMuted, setMasterMuted] = useState(() => bus.isMasterMuted());
  const [musicMuted, setMusicMuted] = useState(() => bus.isMusicMuted());
  const [sfxMuted, setSfxMuted] = useState(() => bus.isSfxMuted());
  const [lastPlayed, setLastPlayed] = useState("");
  const ctx = bus.getContext();
  const ctxState = ctx ? ctx.state : "unavailable";

  // browsers only start audio from a gesture, so unlock first
  const trigger = (btn: SfxButton) => {
    unlockAudio();
    btn.play();
    setLastPlayed(btn.label);
  };

  return (
    <>
      <Section
        title="Mixer"
        right={
          <span className="dp-mono dp-muted" style={{ fontSize: 10 }}>
            ctx: {ctxState}
          </span>
        }
      >
        <SliderRow
          label="Master"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          display={`${Math.round(volume * 100)}%`}
          onChange={(v) => {
            bus.setMasterVolume(v);
            setVolume(v);
          }}
        />
        <div className="dp-row">
          <label className="dp-chip" data-checked={masterMuted}>
            <input
              type="checkbox"
              checked={masterMuted}
              onChange={(e) => {
                bus.setMasterMuted(e.target.checked);
                setMasterMuted(e.target.checked);
              }}
            />
            <span>Mute all</span>
          </label>
          <label className="dp-chip" data-checked={musicMuted}>
            <input
              type="checkbox"
              checked={musicMuted}
              onChange={(e) => {
                bus.setMusicMuted(e.target.checked);
                setMusicMuted(e.target.checked);
              }}
            />
            <span>Mute music</span>
          </label>
          <label className="dp-chip" data-checked={sfxMuted}>
            <input
              type="checkbox"
              checked={sfxMuted}
              onChange={(e) => {
                bus.setSfxMuted(e.target.checked);
                setSfxMuted(e.target.checked);
              }}
            />
            <span>Mute SFX</span>
          </label>
        </div>
        <div className="dp-row">
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              unlockAudio();
              setLastPlayed("unlocked");
            }}
          >
            Unlock AudioContext
          </button>
          {lastPlayed && (
            <span className="dp-mono dp-muted" style={{ fontSize: 10 }}>
              last: {lastPlayed}
            </span>
          )}
        </div>
      </Section>

      <Section title="World SFX" count={WORLD_SFX.length}>
        <div className="dp-grid-3">
          {WORLD_SFX.map((btn) => (
            <button
              key={btn.label}
              type="button"
              className="dp-btn dp-btn-sm"
              onClick={() => trigger(btn)}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Cold SFX" count={COLD_SFX.length}>
        <div className="dp-grid-3">
          {COLD_SFX.map((btn) => (
            <button
              key={btn.label}
              type="button"
              className="dp-btn dp-btn-sm"
              onClick={() => trigger(btn)}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}
