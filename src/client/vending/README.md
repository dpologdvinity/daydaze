# src/client/vending

The soda vending machines: the proximity check, the menu and the machine's paint. Which rooms hold machines, the drinks and their prices are data in `src/game/economy/vending.ts`; the machine models themselves are drawn by `VendingMachines.tsx` in [`../rooms/shared/`](../rooms/shared/README.md) (venues) and `../city/street/CityFurniture.tsx` (the avenue's), both of which use `paintVending`.

## Files

| File               | What it does                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `VendingWatch.tsx` | Once a frame, checks whether the player is within reach of a machine (a room's own or the avenue's) and publishes it. The machine lists are built once |
| `vendingNear.ts`   | Shared state: which machine the player stands at, written by the scene and read by the panel                                                           |
| `VendingPanel.tsx` | Lazy loader, so the menu only downloads near a machine                                                                                                 |
| `VendingMenu.tsx`  | The three made-up drinks, paid from the saved wallet; a bought drink eases a hangover and thirst (it does not sober her up)                            |
| `vendingLook.ts`   | The candy paint: tints only the near-white texels of the model's atlas so the stock stays colored                                                      |
