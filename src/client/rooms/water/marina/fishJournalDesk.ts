// App owns the fishing journal; the fishing scene reports landings here and
// the panel reads the saved records without writing storage itself.
import type { FishJournal } from "../../../../game/hobbies/fishJournal.ts";
import type {
  Catch,
  FishingSpotId,
} from "../../../../game/minigames/fishing.ts";
import { createStore } from "../../shared/store.ts";

export const fishJournalDesk = createStore<{
  journal: FishJournal;
  record: ((spot: FishingSpotId, caught: Catch) => void) | null;
}>({ journal: {}, record: null });
