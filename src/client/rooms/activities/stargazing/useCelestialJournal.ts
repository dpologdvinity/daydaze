// App-owned telescope book. Every commit rechecks live reach, weather,
// focus and the current profile, then pays shared one-time Fame milestones.
import { useEffect, type RefObject } from "react";
import {
  EMPTY_CELESTIAL,
  recordCelestial,
  mergeCelestialJournals,
} from "../../../../game/hobbies/celestial.ts";
import { payHobbyMilestones } from "../../../../game/progression/hobbyRewards.ts";
import { sameSaveIdentity, type SaveV1 } from "../../../../game/save.ts";
import { account } from "../../../net/account.ts";
import { celestialMoment } from "./celestialMoment.ts";
import { telescopeDesk } from "./session.ts";

function ready() {
  const { me, cloudReady } = account.get();
  const desk = telescopeDesk.get();
  return (
    desk.open &&
    desk.readReach?.() === true &&
    (me?.isGuest !== false || cloudReady)
  );
}

export function useCelestialJournal(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (updater: (save: SaveV1) => SaveV1) => void,
) {
  useEffect(() => {
    telescopeDesk.set({
      journal: save.celestial ?? EMPTY_CELESTIAL,
      record: (target, aim, photo) => {
        if (!ready()) return false;
        const current = latest.current;
        const journal = current.celestial ?? EMPTY_CELESTIAL;
        const moment = celestialMoment();
        const next = recordCelestial(
          journal,
          target,
          aim,
          moment,
          journal.lens,
          photo,
        );
        if (next === journal) return false;
        const { signupPending } = account.get();
        setSave((s) => {
          if (!sameSaveIdentity(current, s)) return s;
          const book = s.celestial ?? EMPTY_CELESTIAL;
          const celestial = recordCelestial(
            book,
            target,
            aim,
            moment,
            journal.lens,
            photo,
          );
          return celestial === book
            ? s
            : payHobbyMilestones({ ...s, celestial }, signupPending);
        });
        return true;
      },
      setLens: (lens) => {
        if (!ready()) return;
        const current = latest.current;
        setSave((s) =>
          sameSaveIdentity(current, s) && (s.celestial?.lens ?? "wide") !== lens
            ? { ...s, celestial: { ...(s.celestial ?? EMPTY_CELESTIAL), lens } }
            : s,
        );
      },
      adoptLegacy: (ids) => {
        if (!ready() || !ids.length) return;
        const current = latest.current;
        setSave((s) => {
          if (!sameSaveIdentity(current, s)) return s;
          const celestial = mergeCelestialJournals(
            s.celestial ?? EMPTY_CELESTIAL,
            { ...EMPTY_CELESTIAL, observed: ids },
          );
          return celestial === s.celestial || !celestial
            ? s
            : payHobbyMilestones(
                { ...s, celestial },
                account.get().signupPending,
              );
        });
      },
    });
  }, [save.celestial, latest, setSave]);
}
