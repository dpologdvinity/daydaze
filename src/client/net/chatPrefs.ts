// The player's chat filter setting and the one function that applies it to
// other players' lines.
import { filterChat } from "../../../server/src/chatFilter.ts";
import { createStore } from "../rooms/shared/store.ts";

/** Chat settings, mirrored from the save by App. `strict` is the player's
 * strict-filter choice. The filter is the server's own `chatFilter.ts`, shared
 * so both sides agree on what a mask looks like. */
export const chatPrefs = createStore({ strict: false });

/** Others' chat as you see it: the server already masks slurs; the strict
 * filter masks swearing too. */
export const shownChat = (text: string) =>
  chatPrefs.get().strict ? filterChat(text, { strict: true }) : text;
