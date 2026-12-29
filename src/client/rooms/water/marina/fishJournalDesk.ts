// App owns the fishing journal; the fishing scene reports landings here and
// the panel reads the saved records without writing storage itself. Used by
// `./session.ts` (calls `record`) and `./FishingPanel.tsx` (reads `journal`).
// Until App installs `record`, landings are not saved (the call is skipped).
import type { FishJournal } from "../../../../game/hobbies/fishJournal.ts";
import type {
  Catch,
  FishingSpotId,
} from "../../../../game/minigames/fishing.ts";
import { createStore } from "../../shared/store.ts";

/** `journal`: the saved catches per spot; `record`: App's saver, or null
 * before App has set it up. */
export const fishJournalDesk = createStore<{
  journal: FishJournal;
  record: ((spot: FishingSpotId, caught: Catch) => void) | null;
}>({ journal: {}, record: null });
