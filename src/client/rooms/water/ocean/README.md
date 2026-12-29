# water/ocean

Open Water ([`../OpenWater.tsx`](../OpenWater.tsx)) and Reef Dive
([`../ReefDive.tsx`](../ReefDive.tsx)) parts.

- `session.ts`, `DivePanel.tsx`: live dive state (air, depth, spotted life) and its readouts.
- `ReefProps.tsx`: instanced reef parts from the reef kit GLB (`Scatter`, `Single`,
  `usePart`; the Mermaid Cove borrows its rocks too).
- `SeaLife.tsx`: Seaside Swim's wildlife (fish, dolphins, whales, crabs, gulls).
- `ShackPanel.tsx`: the dive shack's scuba rental counter.

Rules: [`src/game/minigames/dive.ts`](../../../../game/minigames/dive.ts) and
[`src/game/venues/water/openWater.ts`](../../../../game/venues/water/openWater.ts).
