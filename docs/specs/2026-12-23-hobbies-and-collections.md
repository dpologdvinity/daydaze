# Hobbies and collections

Status: implemented (child issues #1370-#1376 shipped in PRs #1382, #1401, #1404, #1407, #1408, #1409, #1410; parent #269 still open)

The owner approved the direction for [#269](https://github.com/dpologdvinity/daydaze/issues/269) on 2026-12-23: a connected hobby journal and museum collection, with fishing and crop mastery first, then pets, cooking, crafting and 200 or more permanent city finds.

## Experience

Daydaze players can build skills and collect records while visiting the city they
already know. A quiet trip to the pond, working in a garden, training a pet,
cooking for friends or crafting a keepsake all lead to tangible personal
accomplishments. The Collections book in the game menu is the place to see
records and discoveries. The existing Museo ng Little Manila remains a
heritage museum and becomes a place to display eligible finds.

The progression design ([`2026-11-19-progression-design.md`](2026-11-19-progression-design.md)) applies: every
hobby feeds overall XP and at least one ladder. All base activities remain
open, including the present fishing spots, cooking games and pet adoption.
Finds are earned through play, with known odds where random, no real-money
purchase, no gambling, no expiry pressure, and no 18+ requirements.

## Approaches

- A shared collection journal built into the existing Collections book ties
  independently playable activities together. It reuses the existing save,
  skill and venue entry points and allows each hobby to ship on its own.
- A city collection and museum first would provide an immediate exploration
  goal, but would delay the records and skill progression of activities
  already available.
- A single combined implementation would require simultaneous save, server,
  UI and world changes across many venues, making verification and rollout
  significantly harder.

The owner chose the first approach, with this order of child issues.

| Issue | Playable outcome                                                          |
| ----- | ------------------------------------------------------------------------- |
| #1370 | Fishing species journal, personal records and rare catches at five waters |
| #1371 | Farm and garden mastery, rare harvests and Hustle XP                      |
| #1372 | Pet bond, training, pet shows, ribbons and Fame XP                        |
| #1373 | Cooking recipes using harvested produce and Hustle XP                     |
| #1374 | Crafting recipes, materials, keepsakes and Hustle XP                      |
| #1375 | At least 200 permanent city collectibles, clues and discovery XP          |
| #1376 | Museum donations and displays, with Fame XP                               |

## Rules for the slices

Use stable catalog IDs and bounded records. Loading a pre-feature save starts a
new collection with the existing gameplay state intact. Unknown items and
invalid quantities are discarded without resetting good records. Successful
transactions consume inputs and grant outputs in a single save update. Repeated
or interrupted actions cannot duplicate one-time awards.

Fishing, existing cooking minigames and pottery already have graded Hustle XP
through the existing prize system. Keep those rewards. New mastery and
discovery rewards need server-owned XP for signed-in accounts and a local save
equivalent for guests. The server should derive reward amounts from an
allowlisted action or milestone, keep a bounded record of paid claims, and
update XP and claims together using the existing revision-checked progress
write. Validate ownership and action eligibility where the server has the
facts. Account synchronization must never silently erase earned XP. A
milestone's one-time claim must be safe to retry after a lost response.

The farm, market, fishing contest and pottery economy is coordinated with
[#215](https://github.com/dpologdvinity/daydaze/issues/215) and its
[`2026-12-19-cozy-loops-design.md`](2026-12-19-cozy-loops-design.md) spec.

## Fishing (first slice)

Each of the five existing waters gains a permanent species checklist with
the player's heaviest catch and a rare species of its own. The journal displays
each water's found/total count, the fish available there, casting distance
needed and bite odds at full power. A complete checklist is the mastery goal.
The fishing panel shows the current water's checklist count and a new catch
updates the record as it lands, even if the player later reels in and leaves.
A lost or spooked fish never counts. Improving a catch replaces the personal
record, and replaying a catch can only produce the same or better best.

The existing five-cast gameplay, grade schedule and Hustle XP at trip completion
continue to pay through the normal prize entry point. Every species remains
available from the start; longer casts and quick strikes already provide
the skill challenge. Each added rare has a low relative bite weight, is
reachable at full power, and respects the existing catch-weight scale of its
water. The game exposes conditional bite odds rather than promising a catch
rate, since the timing of the player's strike determines whether a fish lands.

Design choices for later issues will be specified in their implementation
plans, within the above approved direction.

## Unified discovery catalog

The Collections book has a Catalog page with category filters, missing-item
hints, inspectable acquisition details and earned provenance. The catalog reads
the existing save journals as evidence, without a separate owned-items list.
Vinyl records and restored antiques are included alongside city finds,
wardrobe sets, visits, prizes, museum certificates, photographs, recipes and
crafts. Donated city finds remain in their original discovery entry.

The original closet rewards retain their identifiers and amounts. Four personal
goals reuse the existing claimed-set receipt field for complete craft, recipe,
vinyl and antique collections. Guests can claim the new coin rewards once.
Account holders see completion badges. Authoritative account item ownership and
reward settlement are tracked separately in #2508.
