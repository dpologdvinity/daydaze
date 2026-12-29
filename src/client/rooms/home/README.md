# home

The player's apartment and what happens in it.

- `Apartment.tsx`: the rented one-bedroom scene; `ApartmentPhotos.tsx`: the
  instant-print photo wall as one texture.
- `HomeUses.tsx`, `homeUses.ts`: tap targets (lights, fridge, oven, sinks) and
  their in-memory state.
- `useCarry.tsx`: carrying small furniture.
- `apartmentAudio.ts`: cooldown-limited sound cues.
- `apartmentbuild/` (shell, grow station), `aquascape/` (fish tank),
  `crafting/` (Clay Day workbench), `homeCooking/` (cooking station).

Neighbors: `../real/civic.ts`, `../shared/`, `src/game/` (pantry, crafting
and recipe rules).
