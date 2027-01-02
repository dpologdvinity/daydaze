# src/game/heist

Pure logic for venue backroom infiltration and safe-cracking heists (#253). No React or three.js.

## Files

| File                                   | What it does                                                                                                                      |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `safecrack.ts` (+ `safecrack.test.ts`) | Rhythm-based 3-tumbler safe cracking reusing Bassline's `judgeWithin` windows; 2 straight misses trip the silent alarm.           |
| `stealth.ts` (+ `stealth.test.ts`)     | Guard/bouncer vision cones, sweeping security cameras, cycling laser beams, keycard pickpocket timing, and alarm heat escalation. |
| `venues.ts` (+ `venues.test.ts`)       | Room-local vault layouts for `velvet-room`, `arcade-bar`, and `yacht`, verified against `ROOMS`.                                  |
