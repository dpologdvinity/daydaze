# First night out

How a new player's first session becomes a playable night out (issue #2424,
parent #273). Logic: `src/game/firstNight.ts`. UI: `src/client/ui/menus/Onboarding.tsx`
(the pick) and `src/client/ui/panels/FirstNight.tsx` (the guide).

## Flow

1. Onboarding is three cards: name, starter look, then **Start your night**:
   three buttons (one per progression ladder) or **Just explore**. Skip is on
   the first two cards.
2. Picking a path saves `firstNight: { path, done: false }` and shows the
   **Tonight** card. Away from the venue it offers **Take me there** (the city
   map's own travel: you land on the sidewalk by the venue's door and walk in)
   and **City map**. In the venue it names the start button and the controls.
   The other two paths are buttons on the card (switch any time); the close
   button dismisses (`path: null`), after which nothing prompts again.
3. The path finishes when its ordinary prize pays (`withNightDone` in the same
   save write as `applyPrize`). No starter bonus exists, so nothing can pay
   twice; finishing another path's game also finishes the night.
4. A **What next** card (only when it finishes during that session, never after
   a reload) offers the other two paths, **Meet people** (opens Friends, only
   when connected) and **Keep exploring**. Nothing needs a live peer.

## Paths

| Ladder | Venue           | Room        | Prize game  | Start button     |
| ------ | --------------- | ----------- | ----------- | ---------------- |
| Street | Splat City      | `paintball` | `paintball` | Gear up          |
| Fame   | Karaoke Loft    | `karaoke`   | `karaoke`   | Sing a song      |
| Hustle | Belt Sushi Yard | `sushi-bar` | `sushi`     | Catch some sushi |

All three are 13+ rooms a short walk from the downtown spawn, and none keeps
opening hours (so the night works at any hour; Espresso Lab closes at night).

## Saves

`firstNight` is optional and validated (`cleanFirstNight`). Saves that predate
it have none and are never prompted (they count as onboarded already). Tabs
merge a finished night as finished.
