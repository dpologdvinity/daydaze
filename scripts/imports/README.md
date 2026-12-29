# scripts/imports

Asset import and optimization wrappers (`import-*.sh`). Each one wraps its
Blender build or convert step under `art/` (where there is one) plus
`gltf-transform` (or `ffmpeg` for audio) to write optimized files into `public/`.
Sources, licenses and credits are in `docs/assets.md` and `src/game/core/credits.ts`.

Run from the repo root, for example `bash scripts/imports/import-street.sh`. Each
script's header names its source folders (often downloaded packs under `/tmp`) and
environment variables; `import-garden-dressing.sh` and the Sketchfab step of
`import-courier-phones.sh` need API keys, so run them through `scripts/with-env.sh`.

## Files

| File                                            | What it builds                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| `import-animals.sh`                             | Animals and fish into `public/models/animals/` (optionally only the names given)     |
| `import-cars.sh`                                | Road cars and `-lo` twins into `public/models/cars/`                                 |
| `import-courier-phones.sh`                      | The courier phone booths into `public/models/courier/` at three texture sizes        |
| `import-courier-sounds.sh`                      | Courier one-shot sounds from Freesound originals into `public/audio/`                |
| `import-el.sh`                                  | The El train cars into `public/models/el/`                                           |
| `import-facade.sh`                              | Facade detail bays into `public/models/city-dream/facade.glb`                        |
| `import-fair.sh`                                | Fairground gondola, carousel horse and coaster pieces into `public/models/fair/`     |
| `import-farm.sh`                                | Farm crops, soil plots, buildings and props into `public/models/farm/`               |
| `import-forest.sh`                              | Forest trail trees, logs, rocks and plants into `public/models/forest/`              |
| `import-garden.sh`, `import-garden-dressing.sh` | Community garden crops and props into `public/models/garden/`                        |
| `import-home.sh`                                | Apartment furniture into `public/models/home/`                                       |
| `import-marina.sh`                              | Marina ships and props into `public/models/marina/`                                  |
| `import-motels.sh`                              | Beachside cottages and Suburbia homes                                                |
| `import-nature.sh`, `import-trees.sh`           | Trees, bushes, flowers and grass into `public/models/nature/` (palms into `street/`) |
| `import-ocean.sh`                               | Reef props and gulls into `public/models/ocean/`                                     |
| `import-speedway.sh`                            | Speedway oval assets into `public/models/speedway/`                                  |
| `import-street.sh`                              | The street kit (crosswalks, manholes, bollards) into `public/models/street/`         |
| `import-train.sh`                               | The Amusement Park's kiddie train into `public/models/fair/`                         |
| `import-transit.sh`                             | Bus, van and bus stop into `public/models/transit/`                                  |
| `import-vendors.sh`                             | Street vendor props into `public/models/vendors/`                                    |
| `import-yards.sh`                               | Block-yard props into `public/models/yards/`                                         |
