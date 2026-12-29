// Bridge between the App (which owns the save) and the museum scene: the panel
// and the display case read the current save here and call `donate`.
// `useMuseumDonations` fills it; both fields are null until it mounts, so
// consumers must tolerate an unbound desk.
import type { SaveV1 } from "../../../../game/save.ts";
import { createStore } from "../../shared/store.ts";

/** `save` is the latest save; `donate(id)` requests a donation by museum item
 * id and is a no-op for ineligible or already donated items. */
export const donationDesk = createStore<{
  save: SaveV1 | null;
  donate: ((id: string) => void) | null;
}>({ save: null, donate: null });
