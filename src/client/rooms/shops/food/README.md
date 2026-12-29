# shops/food

Restaurant, cafe and bakery rooms and their shared building blocks.

- Rooms: [`Bistro.tsx`](Bistro.tsx), [`RamenShop.tsx`](RamenShop.tsx),
  [`UbeBakery.tsx`](UbeBakery.tsx), [`BobaMatchaCafe.tsx`](BobaMatchaCafe.tsx),
  [`FilipinoJoint.tsx`](FilipinoJoint.tsx), [`HaloHaloCafe.tsx`](HaloHaloCafe.tsx).
  Each builds on the shared shell in [`real/`](real/README.md).
- Order-game overlays: [`BobaPanel.tsx`](BobaPanel.tsx),
  [`HaloHaloPanel.tsx`](HaloHaloPanel.tsx), [`RamenPanel.tsx`](RamenPanel.tsx),
  [`CookOffPanel.tsx`](CookOffPanel.tsx) and the cook-off's module-level
  session [`cookOffSession.ts`](cookOffSession.ts).
- [`FoodRoom.tsx`](FoodRoom.tsx): the seated regulars (`Diners`).
- [`palette.ts`](palette.ts): the `CounterStaff` type only (no palette).
- [`real/`](real/README.md), [`wave2/`](wave2/README.md),
  [`wave3/`](wave3/README.md): kits, instanced model sets and canvas signs, by
  build wave.

Order rules come from `src/game/`; the shared `OrderPanel` is in
[`../../shared/`](../../shared/OrderPanel.tsx). The rooms here, plus the sushi
bar, espresso lab, skate diner and patisserie, also borrow the kits.
