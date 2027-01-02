# Crop mastery and rare harvests

Status: done (PR #1401, issue #1371; detailed crop models in PR #1473).

Issue [#1371](https://github.com/dpologdvinity/daydaze/issues/1371), the second
child of #269.

## Experience

Harvesting success records the crop in the farm or garden journal, with
milestones at 1, 5 and 15 harvests worth 20, 40 and 80 Hustle XP. A rare
variety discovered on a harvest is worth another 50 XP once for that crop.
Farm and garden tomato records are distinct. Every plant has a roughly 10%
chance of its rare variety, determined by its planting time and plot. The
ordinary produce and its price remain the same, including when a rare
variety is discovered.

Each venue has a Mastery tab, also available in the Collections book under
Crops. Planting, watering and harvesting use short action feedback, including
recorded water on grass and rustling leaves. Rare finds add a chime.

## Persistence and account XP

- Each existing farm/garden save has a bounded, validated crop mastery field.
  It is updated by the same pure harvest transaction that empties the plot and
  adds produce. Legacy saves start with an empty mastery record.
- The shared milestone catalog derives fixed claim IDs and rewards from the
  harvest record. Local save updates pay the claims optimistically, preserving
  coins earned from rank changes.
- For accounts, the existing save upload reconciles the validated journal
  with the server's separate paid claim list. The new milestone, its XP and
  the uploaded save are committed in the same revision-checked D1 batch.
  A first guest upload imports only claims present in its journal.
- The client repeats uploads of journals with unacknowledged milestones.
  This makes a failed request safe to retry and the server's XP authoritative.
- The current server trusts validated client-owned farm/garden journals, as it
  does the rest of hobby inventory. The fixed catalog bounds the entire set
  of claims. Server-authoritative crop growing is a future economy change.

## Assets

The Fruit and vegetable basket by Katydid (CC BY 4.0) comes from Sketchfab.
The untouched [download](https://github.com/dpologdvinity/daydaze/tree/original-assets/sketchfab/426cae0261f14f518210bd9253d48f80),
license and checksum are archived on the original-assets branch. The in-game
variants are normalized to 0.65 m and exported from the same source by
`art/props/harvest/build_basket.py`. Performance uses a medium variant up close;
Balanced and Realistic use the fully detailed variant nearby. Distant views
use the small optimized variant. The original source retains its distinct
geometry, and the high-quality version uses 2048 px textures.

Four CC0 sound effects come from Freesound. The unmodified downloaded HQ
previews, source URLs, license and checksums are archived on the
[original-assets branch](https://github.com/dpologdvinity/daydaze/tree/original-assets/freesound)
under IDs 540264 (planting), 419407 (watering), 178615 (harvesting), and 878616
(rare harvest reward). Convert with FFmpeg `-ac 1 -c:a libopus -b:a 48k`.
The common chore animation entry point plays the three recordings once per
successful action. The harvest session plays the separate rare reward.
The two public venues preload the new files after audio unlock.

## Implementation checks

- Pure crop tests cover successful and failed harvests, old saves, independent
  crop records, and fixed rarity through changed harvest time/yield.
- Pure milestone and D1 tests cover duplicate claims, guest import,
  concurrent submissions and the atomic save/XP write.
- Browser tests exercise the normal plot harvest and mastery panels.
- Screenshot capture checks the farm and garden panels and the farm basket
  with both low and ultra graphics close to the camera.
