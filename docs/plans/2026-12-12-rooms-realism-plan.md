# Rooms: real and part of the city (2026-12-12)

Status: in progress. Track A issues #665 to #667, #669 to #671 are closed; #668, #672, #673 and #674 are open. Track B waves 1 to 4 (most rooms) landed with PR #768.

`src/game/credits.ts` is now `src/game/core/credits.ts`.

The owner's ask: redesign every room so it is part of the world and looks
and feels like real life, from online references. This plan splits that into
the walk-in program (the structure) and a per-room realism pass (the look),
run by agents from `feat/real-city`.

## Track A: walk-in interiors (structure)

The design is `docs/specs/2026-12-04-walk-in-interiors-design.md`; the
issues are #665 to #674. Order:

1. #665 shells, door openings, see-through windows and the pure placement
   registry, piloted on the seven food shops (`FOOD_ROOM_EXITS`). Started
   2026-12-12 (Opus agent `walkin`).
2. #666 streaming by visibility and the inside / doorway / sidewalk budget
   views; #667 one sky and light rig inside and out; #668 venue from
   position.
3. #669 to #672 the remaining venue groups and the tower lobbies; #673 the
   gated outdoor places; #674 props, patrons and staff.

## Track B: per-room realism (look)

Reference pack: `docs/plans/2026-12-12-room-references.md` (per room: the
real-world analog, reference photos, proportions, materials, lighting,
furniture, signage, and the CC0 models and textures to use). Each wave is
two or three Sonnet agents, each with three or four rooms of one kind, and
every room gets:

- real plan proportions and ceiling height from the references, fitted to
  the spec's shell size for that venue;
- PBR floor, wall and ceiling sets (ambientCG, Poly Haven) through the
  existing `surface()` materials, albedo in real ranges, wear where feet and
  hands go;
- furniture and fixtures from CC0 models (Poly Haven first), instanced,
  recorded in `docs/assets.md` and `src/game/credits.ts`;
- practical lighting that matches the venue (warm pendants over tables,
  cool fluorescents in a bodega, neon only where a real one hangs), within
  the four-light cap: emissive fixtures plus baked-looking fill, one or two
  real lights at most;
- clutter at real density (menus, condiments, posters, cables, trash,
  stock on shelves), signage with handwritten copy;
- the exterior visible through windows and the door once Track A places the
  shell; until then the room keeps its standalone scene;
- shots from the entrance, the counter or bar and a seat, by day and at
  night, judged against the references before the agent reports.

Waves (by kind, so one agent learns one material language):

1. Food: filipino-joint, boba-matcha, ube-bakery, halo-halo-cafe |
   ramen-shop, sushi-bar, bistro, patisserie | kamayan-hall, espresso-lab,
   skate-diner, lune.
2. Bars and clubs: velvet-room, violet-hour, pulse, la-noche | back-room,
   wine-bar, tiki-bar, jazz-club | arcade-bar, orbit, karaoke, bowling |
   rooftop-bar, hotel-rooftop, warehouse, yacht.
3. Shops: florist, bookshop, vinyl-vault, video-store | thrift-temple,
   sugar-rush, market, surf-shack | salon, piercing, pottery, gallery |
   dealership, galleria, museum, green-haze (18+ gate stays).
4. Sport and play: gym, courtside, ice-rink, roller-rink | skatepark,
   paintball, laser-tag, mini-golf | driving-range, gridiron, stadium, dome
   | boardwalk-arcade, drive-in, speedway, amusement-park.
5. Outdoor and water: plaza, garden, farm, forest | marina, open-water,
   reef-dive, mermaid-cove | water-park, zoo, aquarium, catwalk.
6. Home and civic: apartment, music-studio, hospital, jail, haunted-house.

## Rules for every wave

- One agent, one worktree (`.worktrees/real-city`), no commits: the main
  session commits each room as it is judged.
- Download, don't build; CC0 first; credit CC-BY.
- A room's existing tests, room id, hints and `ROOM_SHOTS` stay valid.
- Low tier: a room's view stays under 250 draw calls and 300k triangles.
