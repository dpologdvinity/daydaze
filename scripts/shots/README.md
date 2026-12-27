# scripts/shots

Screenshot capture, PR shot selection, merged-shot galleries, carry-over checks,
diffing, and video/audio recording scripts. TypeScript scripts run with
`node --experimental-strip-types scripts/shots/<name>.ts`; the `*.test.ts` files
beside them run under `npm test`.

## Files

- **Capture & plans:** `screenshots.ts`, `shot-plan.ts`, `lineup-shot.ts`,
  `shot-diff.py`, `shots-paths.ts`
- **PR & merge galleries:** `pr-shots.ts`, `pr-shot-request.ts`,
  `merged-shots.ts`, `merged-shots.sh`, `shot-carry-over.ts`,
  `shot-carry-over.sh`
- **Recording:** `record.ts`, `build-recordings.sh`
