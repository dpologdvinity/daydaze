// The game clip the player's doll plays during an in-world game (a dig, a
// dive, an aim). A game sets it while it runs; PlayerController reads it and
// lets it override the picked mood, the way a paired emote does.

import { useEffect } from "react";
import type { GameClipId } from "../../../../game/dance/moves.ts";
import { createStore } from "../store.ts";

/**
 * The clip playing now and which game set it, or nothing. `move` is the clip
 * id; `by` the name of the game that set it (so only it can clear it).
 */
export const gameClip = createStore<{
  move: GameClipId | null;
  by: string | null;
}>({
  move: null,
  by: null,
});

/**
 * Plays `move` on the player's doll while it is set; `null` hands the doll
 * back. Only clears a clip this game set (and on unmount), so a game that
 * stops never wipes another game's clip. A game that sets a clip while another
 * is playing replaces it. `by` names the caller ("fishing", "diving").
 */
export function useGameClip(by: string, move: GameClipId | null): void {
  useEffect(() => {
    if (move) gameClip.set({ move, by });
    else if (gameClip.get().by === by) gameClip.set({ move: null, by: null });
  }, [by, move]);
  useEffect(
    () => () => {
      if (gameClip.get().by === by) gameClip.set({ move: null, by: null });
    },
    [by],
  );
}
