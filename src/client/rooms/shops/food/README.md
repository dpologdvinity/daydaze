# shops/food

Restaurant, cafe and bakery rooms and their shared building blocks.

- `Bistro.tsx`, `RamenShop.tsx`, `UbeBakery.tsx`, `BobaMatchaCafe.tsx`,
  `FilipinoJoint.tsx`, `HaloHaloCafe.tsx`: the room scenes.
- `*Panel.tsx`, `cookOffSession.ts`: order-game overlays and their module-level sessions.
- `FoodRoom.tsx`: seated diner cast; `palette.ts`: counter staff and palettes.
- `real/`, `wave2/`, `wave3/`: kits, instanced model sets and canvas signs, by build wave.

Order rules come from `src/game/`; the shared `OrderPanel` is in [`../../shared/`](../../shared/OrderPanel.tsx).
