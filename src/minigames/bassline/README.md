# bassline

Bassline, the DJ booth rhythm game at Pulse: notes fall down four lanes to
a 120 BPM chart (one note per beat, 32 notes); hit them with D F J K, the
arrows or the pads. A set is graded S/A/B/C on accuracy; the best set of a
visit is reported on close.

- `engine.ts`: pure chart, judging and grading rules, ported from Club Lion's
  DJ Beat Drop. Tested by `engine.test.ts`.
- `mixer.ts`: procedural Web Audio backing groove (kick, hi-hat, bass, arp,
  airhorn) on the shared audio bus music channel; silent when Web Audio is
  unavailable. Tests: `mixer.test.ts`, `mixer.running.test.ts`.
- `Bassline.tsx` / `Bassline.css`: the view; owns the timing loop and
  reports the best set on close.

Connects to: [`src/audio/audioBus.ts`](../../audio/audioBus.ts),
[`src/audio/instrumentSynths.ts`](../../audio/instrumentSynths.ts) (drum
hits), [`../Dialog.tsx`](../Dialog.tsx), the timing assist in
[`src/client/effects/minigameAssist.ts`](../../client/effects/minigameAssist.ts)
and the jail HUD ([`src/client/ui/hud/JailHud.tsx`](../../client/ui/hud/JailHud.tsx)),
which also opens it.
