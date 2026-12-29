# bassline

Bassline, the DJ booth rhythm game at Pulse: notes fall down four lanes to
a 120 BPM chart; hit them with D F J K, the arrows or the pads.

- `engine.ts`: pure chart and judging rules, ported from Club Lion's DJ Beat
  Drop. Tested by `engine.test.ts`.
- `mixer.ts`: procedural Web Audio backing groove on the shared audio bus
  music channel; silent when Web Audio is unavailable. Tests:
  `mixer.test.ts`, `mixer.running.test.ts`.
- `Bassline.tsx` / `Bassline.css`: the view; owns the timing loop and
  reports the best set on close.

Connects to: `src/audio/audioBus.ts`, `../Dialog.tsx` and the jail HUD
(`src/client/ui/hud/JailHud.tsx`), which also opens it.
