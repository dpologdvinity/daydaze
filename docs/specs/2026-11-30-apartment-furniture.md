# Furnish your apartment and invite friends over (#207)

Status: partly implemented (all three slices shipped, #207 closed; the
hardware-store room is still under "Not built"). Lives in `src/game/home/` and
`RoomCore`'s `use` message in `server/src/`.

## Why

Decorating (`src/game/home/decor.ts`), the lockable door and friend visits
(`/ws/home/:ownerId`) already work, and the owner can sit and lie on the sofa
and bed. What is missing is what makes a home feel real: furniture you earn,
things that do what they do in real life, and guests who can use them. This is
the strongest social hook, and it reuses the multiplayer and asset work done.

## Decisions

Built in three slices, one pull request each.

### Slice 1: owning furniture

- **Ownership.** `Save.furniture` holds how many of each piece you own
  (`Partial<Record<FurnitureId, number>>`, validated on load). You can place
  a piece only while placed < owned; the decorating panel lists what you own
  and how many are left. Removing a piece puts it back in the stash, not in
  the bin.
- **Nobody loses a home.** On load, owned is raised to the placed count, so a
  home saved before this keeps every piece. A new save starts with the
  original eight pieces (sofa, bed, table, lamp, rug, plant, shelf, TV), one
  each: an apartment you can live in on day one.
- **Prices.** One `FURNITURE_PRICES` row per piece (coins), cheap secondhand
  at the Thrift Temple. The wall prints keep the "variant" model: buying a
  print buys the frame, every look is free.
- **Where it sells.** The Thrift Temple sells the Living, Bed and desk, Plants
  and decor and Wall groups. Kitchen and Bath pieces follow with the
  hardware-store room (Not built).
- **Buying** goes through `spend` (`wallet.ts`) like every shop. Coins and
  purchases are client-owned today (`docs/guides/security.md` "Known gaps"), so the
  server only checks the shape and size of the save.

### Slice 2: things work like real life

Each piece gets an optional `use` in a data table (`src/game/home/uses.ts`),
read by one generic client hook; no per-piece components.

- **Sit and lie:** exists (`homeSeats`); extended to the armchair, loveseat,
  stool and single bed (the L-shaped corner sofa waits for its own seats).
- **Switch:** lamps, TVs, fireplace, neon and string lights toggle on and off;
  lit pieces glow only while on. Switches are cheap emissive changes, never a
  new real light (low-tier budget: four).
- **Open and take:** the fridge hands over a snack or drink through
  `consumeFood` (the existing hunger and thirst path); the oven cooks a meal
  you then hold; the sink and shower use the "interact" clip; the toilet and
  bathtub use the seat path.
- **Pick up and put down** (small pieces: vase, desk lamp, trash can, stool;
  the "pick-up" clip, then the Carrying walk; set down on any free cell with
  `moveFurniture`) is built (#576): a "Pick up" chip over each such piece,
  owner only; rules in `src/game/home/carry.ts`. A carried piece stays in the
  saved layout and is only hidden, so nothing new is saved. Its old tap target
  is dropped while it is in her hands.
- Clips: the oven plays the existing "stir" game clip; every other use plays
  "interact" (the mocap reach, added to the game clips). Nothing new is built.
- Piece state (on or off, open, carried) lives in room memory, not the save.

### Slice 3: guests

- **Who may enter** is unchanged: friends of the owner, door unlocked, owner
  present.
- **What guests may do** is an owner setting on the home, `guests`:
  `"look"` (see only) or `"use"` (the default: sit, lie, switch, open, take
  food). Guests can never place, move, rotate, recolor or remove furniture, and
  never see or change the owner's save. Carrying is owner-only, so a guest
  cannot rearrange the room.
- **Protocol.** One new client message, `use`, carrying the piece's key (a
  catalog id and cell). `RoomCore` checks the sender is in the room, the owner
  is home, the owner's setting allows it, and the piece is a light or screen in
  the owner's layout, then flips it and sends everyone inside the new
  switched-off list (`pieces`, also sent to those who arrive later). Anything
  else is dropped. Only switches are shared: the fridge, oven and sinks stay
  personal and local. `use` has its own rate limit.
- `docs/guides/security.md` gets an "Apartments" bullet under "What is protected"
  listing the above.

## Constraints

- Pure rules in `src/game/home/`, tested first; the client stays thin.
- Everything from the network or `localStorage` is validated; the save stays
  under its 64 KB cap (`MAX_HOME_ITEMS` stays 200).
- Low-tier render budget: repeated pieces share instanced meshes; nothing is
  allocated in `useFrame`.
- No new assets: the 3D models are already in `public/models/home/`.

## Not built

- Hardware-store room for Kitchen and Bath pieces.
- Gifting furniture, trading, visitors leaving notes.
- Persisting piece state (a lamp left on) across sessions.
- Cooking clips and a recipe system beyond one meal per oven use.
