// Connects the local profile's private mural portfolio to the gallery. A
// stale draft cannot write to a new profile or silently overwrite a revision.
import { useEffect, type RefObject } from "react";
import { sameSaveIdentity, type SaveV1 } from "../../../../game/save.ts";
import { payHobbyMilestones } from "../../../../game/progression/hobbyRewards.ts";
import { account } from "../../../net/account.ts";
import { applyMuralAction, muralDesk } from "./muralDesk.ts";

const ownerKey = (save: SaveV1) =>
  save.profileId ? `profile:${save.profileId}` : `legacy:${save.name}`;

export function useMuralDesk(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (change: (current: SaveV1) => SaveV1) => void,
): void {
  const owner = ownerKey(save);
  useEffect(
    () => muralDesk.set({ owner, portfolio: save.murals }),
    [owner, save.murals],
  );
  useEffect(() => {
    muralDesk.set({
      commit: (requestedOwner, action) => {
        const before = latest.current;
        if (requestedOwner !== ownerKey(before)) return null;
        const preview = applyMuralAction(before.murals, action);
        if (!preview) return null;
        const { signupPending } = account.get();
        setSave((current) => {
          if (
            !sameSaveIdentity(before, current) ||
            ownerKey(current) !== requestedOwner
          )
            return current;
          const murals = applyMuralAction(current.murals, action);
          return murals && murals !== current.murals
            ? payHobbyMilestones({ ...current, murals }, signupPending)
            : current;
        });
        return preview;
      },
    });
    return () =>
      muralDesk.set({ commit: null, owner: "", portfolio: undefined });
  }, [latest, setSave]);
}
