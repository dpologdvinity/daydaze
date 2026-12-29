# scripts/assets

Offline asset fetching, generation, and post-processing scripts. Run
TypeScript scripts with `node --experimental-strip-types scripts/assets/<name>.ts`,
Node scripts with `node scripts/assets/<name>.mjs` (use `bash scripts/with-env.sh`
when API keys are required), and Python scripts with `python3 -I`.

## Files

| File                       | What it does                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `fetch-fabrics.ts`         | Downloads CC0 grey fabric maps into `public/textures/fabrics/`                                                                   |
| `fetch-textures.ts`        | Downloads CC0 PBR texture sets (Poly Haven, ambientCG) into `public/textures/`                                                   |
| `fix-garden-crop-alpha.py` | Sets base-color alpha to opaque in optimized garden crop GLBs (run after `import-garden.sh`)                                     |
| `freesound.mjs`            | Searches and downloads Freesound previews (CC0 and CC-BY)                                                                        |
| `gen-infill.ts`            | Writes `src/game/city/buildings/infill.generated.ts` from `src/game/city/buildings/infill.ts`                                    |
| `gen-sounds.mjs`           | Generates sound effects and music beds with ElevenLabs into `public/audio/` (costs credits)                                      |
| `mh-irises.mjs`            | Builds the doll's iris textures from MakeHuman eye materials (`public/models/doll/textures/iris/`) and prints their catalog rows |
