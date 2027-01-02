# src/game/hobbies

Pure hobby, craft, harvest, journal and collection rules. No React or three.js imports; unit tests sit beside each module as `*.test.ts`. The hobby rooms and panels in `src/client/` read these. Most modules keep a permanent record in the player's save, so each one cleans untrusted save data and can merge two copies of a save (two tabs or devices) without losing or double counting progress.

## Files

| File                 | What it does                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `cooking.ts`         | Home cooking: recipes of timed steps that spend farm and garden produce, the recipe journal and receipt merging.    |
| `crafting.ts`        | The Clay Day handcraft workshop: crafts from produce and fired pots, the craft journal, receipts and merging.       |
| `cropMastery.ts`     | Permanent harvest counts per crop (and plot) for the farm and garden, plus the seeded rare-harvest roll.            |
| `harvestLedger.ts`   | Harvest receipts so a harvest seen by two devices pays once and clears its plot once; merges two sides.             |
| `gardenBouquets.ts`  | Bouquets made from garden produce, recipe pairing notes and where a bouquet is displayed in the apartment.          |
| `fishJournal.ts`     | Personal fishing records: species discovered per spot and heaviest catches.                                         |
| `museumDonations.ts` | The museum's donation catalog (city finds, rare catches, rare harvests) and who may donate what.                    |
| `secretChains.ts`    | Year-round physical clue chains: ordered inspections, saved keepsakes and one-time shared hobby milestones.         |
| `museumTrails.ts`    | Museum field trails: ordered visits to city venues with a fame reward for finishing.                                |
| `petTraining.ts`     | Pet bond, trick practice and solo shows with ribbons.                                                               |
| `restoration.ts`     | Thrift Temple restoration: buy, clean, sand and finish an antique, with provenance and a one-time furniture reward. |

The asset tests (`cookingDishAssets.test.ts`, `farmCropAssets.test.ts`, `hobbyAssets.test.ts`) check that every dish, crop and hobby item has its model or icon.

The voluntary connected journeys in `journeys.ts` combine existing recipe,
restoration, photo and fishing/museum records into visible next steps in
Collections → Journeys. A player may pause or switch routes without losing
actual hobby progress. Completion is a personal journal marker; the existing
activity paths continue to award XP, coins and display objects. Framed photos
are verified against the device-local album (the completion marker persists).
