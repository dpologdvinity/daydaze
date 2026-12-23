# Hair texture quality investigation (#1176)

## Current state

The issue's original assumption that every texture is capped at 1024 is stale.
`scripts/optimize-doll.sh` preserves authored dimensions and encoding for near
hair; its distant hair uses a 128-pixel cap. Original-map fixes in #1369 and
#1384 are still open; #1267 merged. A low-tier near doll can therefore download
full-size original maps today. Restored MakeHuman assets must be assessed against
those PRs' final heads, not an older 1024-pixel output.

#1396 adds a model-detail setting independent of lighting tier. It switches
geometry and keeps distance LOD; it does not implement a separate hair texture
quality selector. Texture choice must follow the issue's low versus high/ultra
tier requirement regardless of model-detail setting. Coordinate with the owner
if this policy should instead follow the independent model-detail switch.

## Source inventory

The table below measures maps referenced by the MakeHuman material files from
the `original-assets` branch. Each listed style has at least one authored map
with a dimension over 1024 pixels. Counts are actual source sizes, not a claim
that every current shipped GLB retains the original map or full geometry.

| Style                                                                                        | Referenced map dimensions                 |
| -------------------------------------------------------------------------------------------- | ----------------------------------------- |
| bob, lob, sidebob, blunt-bob                                                                 | diffuse, normal and specular: 3600 × 3600 |
| pigtails, messy-french-braid, messy-bun, fishtail, crew, slick-back, ivy-league, short-curls | diffuse: 2048 × 2048                      |
| puffs                                                                                        | diffuse and normal: 2048 × 2048           |
| top-knot                                                                                     | diffuse, normal and AO: 2050 × 2050       |
| slick-pony, short-locs, curtains                                                             | diffuse: 4096 × 4096                      |
| two-braids                                                                                   | diffuse: 2160 × 2160                      |

The following audited MakeHuman sources have no referenced present map larger
than 1024: waves, long-straight, mid-wavy, mid-straight, cornrows, quiff, shag,
tousled, sleek-side, rapunzel, long-waves, layered-long, side-fringe,
spiky-pony, italian-bob, claw-clip, bixie, messy-top-bun, messy-fringe,
french-bob, collarbone-lob and half-up-pony. Several material files reference
absent optional normals; they cannot be counted as authored available maps.
The archived MakeHuman inventory lacked the `hair_07` butterfly folder; that
style was archived from the closet and its source needs separate verification.
The five current Miccall textured styles have 512 × 512 source maps. Pocolov
mermaid and wispy-layers maps range from 128 × 512 to 256 × 1024. None benefit
from upscaling to 2048. New and pending source collections must be inventoried
when merged rather than assumed to match this snapshot.

## Proposed implementation

1. From each final full-fidelity near GLB, derive a low-texture near GLB capped
   at 1024 and a high-texture near GLB capped at 2048, preserving aspect ratio,
   material factors, alpha semantics, UVs, color spaces, normal and auxiliary
   maps, original-dye metadata and full geometry. Never upscale a source.
   Generate a manifest only for styles with a meaningful larger source map;
   styles without one reuse a single asset. Do not use the 128-pixel `-lo`
   geometry file for the player's low-tier near hair.
2. Choose the texture variant at the hair URL boundary using render tier and
   body type; preserve #1396's independent geometry-detail and distance choices.
   Load only the chosen URL, including in preload, closet and lineup paths;
   provide a safe fallback for missing variants. Avoid remounting or disposing
   shared cached materials incorrectly during live quality changes.
3. Verify binary material and geometry invariants against the authored near
   GLB; verify both body variants and ensure low never requests the high file.
   Compare both-tier close-ups, measure compressed download sizes and decoded
   GPU texture memory (including mipmaps and distinct maps) in closet and crowd,
   and confirm the existing low-tier memory budget.

The offline asset generator depends on the final original-map restorations and
an agreed variant manifest and URL scheme. Reusing a rebuilt low-resolution GLB
as input would irreversibly lose source detail. Implement after those inputs and
the #1396 integration settle; current source preservation alone does not prove
specular-glossiness export fidelity for upcoming MotionStudioArts imports.

## Offline variant prototype

`node art/doll/hair-texture-variant.mjs source.glb output.glb 1024` derives a
bounded copy; pass `2048` for the high variant. The destination must not exist.
The source remains untouched and is the highest-quality archive. The tool
accepts embedded PNG, JPEG or WebP, rejects unknown glTF extensions and
unsupported color profiles, and retains geometry, material metadata and meshopt
payloads. PNG and WebP outputs use lossless encoding after resampling; JPEG uses
quality 95 without chroma subsampling. Resampling still changes texture pixels.

For the #1369 bob source and both derived variants, glTF Validator reported zero
errors and two warnings each. A 512 × 512 comparison of the source diffuse
alpha against the 1024 and 2048 variants measured threshold-0.5 coverage of
87.733%, 87.772% and 87.796% respectively. Mean angular differences between
similarly sampled source and variant normals were 0.46° and 0.74° (maximum
1.98° and 2.14°). These are measurements on one model, not visual sign-off or a
guarantee for other sources. Validate each batch and review source and both
variants in-game before shipping. Tier selection and memory measurements remain
separate work; this prototype does not alter runtime loading.
