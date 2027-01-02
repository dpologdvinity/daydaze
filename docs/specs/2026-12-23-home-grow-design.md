# Private apartment grow hobby

Status: implemented (PR #1387 / lives in `src/game/home/grow.ts`); owner approved the two-plot apartment station.

Issue #280. The owner approved the private apartment station with two plots.
The hobby is a small fictional gardening game with the community garden's
plant, water, wait and harvest rhythm.

## Approaches

- Private apartment station (chosen): use two small pots, the home panel,
  licensed plant art and the pouch. The player's own home provides privacy.
- Adult community garden section: reuses the public room, but would require
  protecting shared scenery and would move the hobby out of the home.
- Separate private room: offers more space but requires another room, portal
  and streaming setup for a two-plot hobby.

## Game rules

- The station and all actions require the development-only adult tier and the
  player's own apartment. Visitors never see another player's station.
- Two pots start empty. Select a strain already defined by the pouch and pay
  8 coins to plant a fictional seed. One action waters an occupied pot.
- A plant is ready 90 seconds of game-session wall time after watering. Time
  continues across room exits and reloads. These are fictional game timers.
- An unattended plant becomes wilted after 24 hours. Watering recovers it.
  A wilted plant cannot be harvested until recovered. There is no crop death.
- A ready pot yields two existing pouch items of its selected strain
  (`joint-<strain>`). No automatic consumption or coin reward. If the pouch
  cannot hold the entire harvest, leave the plant ready for a later attempt.
- A seed purchase and a harvest change the plot and wallet or pouch together.
  Repeated clicks and failed actions cannot duplicate rewards or spend twice.

## Presentation and persistence

The apartment's existing practice shelf gets two small clay pots and growing
foliage using licensed Sketchfab plant models. A Grow garden button
in the apartment panel opens the station, with each pot's strain, remaining
wait and available actions. It uses the existing farm work clips and newly
recorded soil, water and harvest sound effects. The station adds no lights
and keeps all activity in the apartment. No new dialogue is needed. Downloaded
models and recordings are credited and reproduced by the import scripts.

Save the two plots alongside the pouch in SaveV1, defaulting older saves to
empty pots. Validate timestamps, strain IDs and the bounded two-pot shape.
Preserve adult save data across a teen-tier load; the teen client cannot use it.

Verify the pure transitions, rejected attempts, cap behavior, save round-trip,
adult/teen entry, reload and low-tier apartment rendering.

## Model detail

The original Sketchfab downloads and unmodified high-quality audio previews
are archived on `original-assets` under `home-grow/`. The young plant uses the complete source geometry. The mature
plant uses its optimized model on Performance when the camera is at least
3 meters away; close views and the Balanced and Realistic presets use the
full source geometry with 2K textures.
