// Collections: a tabbed book of everything the player has gathered: city finds,
// the photo album (every place you've been, photo assignments and your latest
// snapshots), crafts, recipes, pet training, closet sets you can complete for a
// reward, crop mastery, the fishing journal, and a sticker book with your best
// grade in each game. Rules in src/game/economy/collections.ts; the snapshots
// live on this device (`../../albumSnaps.ts`). Open state and tab are in
// `../state/collectionsBook.ts`; `App.tsx` mounts this and supplies the save slices.

import { CollectionCatalog } from "./CollectionCatalog.tsx";
import { CityFindJournal } from "./CityFindJournal.tsx";
import { Sheet } from "../kit/index.ts";
import { useEffect, type JSX } from "react";
import { COLLECTION_TABS, collectionsBook } from "../state/collectionsBook.ts";
import {
  ALBUM_PLACES,
  CLOSET_SETS,
  setProgress,
  stickers,
} from "../../../game/economy/collections.ts";
import type { RecordId } from "../../../game/economy/records.ts";
import type { Restoration } from "../../../game/hobbies/restoration.ts";
import type { CraftSave } from "../../../game/hobbies/crafting.ts";
import { CraftRecords } from "./CraftRecords.tsx";
import type { CookingSave } from "../../../game/hobbies/cooking.ts";
import { RecipeRecords } from "./RecipeRecords.tsx";
import type { PetSave } from "../../../game/venues/outdoors/pet.ts";
import { PetTrainingRecord } from "./PetTrainingRecord.tsx";
import {
  CROP_IDS,
  CROPS,
  type FarmSave,
} from "../../../game/venues/outdoors/farm.ts";
import {
  GARDEN_CROP_IDS,
  GARDEN_CROPS,
  type GardenSave,
} from "../../../game/venues/outdoors/garden.ts";
import { CropMasteryList } from "./CropMasteryList.tsx";
import {
  fishProgress,
  fullCastOdds,
  type FishJournal,
} from "../../../game/hobbies/fishJournal.ts";
import { FISHING_SPOTS } from "../../../game/minigames/fishing.ts";
import { typedKeys } from "../../../game/core/typed.ts";
import type { Bests } from "../../../game/economy/prizes.ts";
import { ROOMS, type RoomId } from "../../../game/rooms.ts";
import {
  PHOTO_ASSIGNMENTS,
  PHOTO_SETS,
  PHOTO_SET_XP,
  type PhotoAssignmentId,
} from "../../../game/photo/photoAssignments.ts";
import { FRAME_LIMIT, frameSnap, loadSnaps, snaps } from "../../albumSnaps.ts";

/** Opens or closes the book through its shared store. */
const setOpen = (open: boolean) => collectionsBook.set({ open });

/**
 * Every prop is a slice of the save, shown read-only. Claim callbacks settle
 * completed closet and personal collection goals. Renders nothing while the book
 * is closed.
 */
export function Collections({
  visited,
  wardrobe,
  claimed,
  bests,
  finds,
  donations,
  crafts,
  cooking,
  pet,
  farm,
  garden,
  fishJournal,
  photoAssignments,
  records,
  restoration,
  cabinetRestoration,
  guestPhotoRewards,
  onClaim,
  onHobbyClaim,
}: {
  visited: readonly RoomId[];
  wardrobe: readonly string[];
  /** Sets whose reward is already claimed. */
  claimed: readonly string[];
  bests: Bests;
  finds: readonly string[];
  donations: readonly string[];
  crafts: CraftSave;
  cooking: CookingSave;
  pet: PetSave | null;
  farm: FarmSave;
  garden: GardenSave;
  fishJournal: FishJournal;
  photoAssignments: readonly PhotoAssignmentId[];
  records: readonly RecordId[];
  restoration: Restoration | undefined;
  cabinetRestoration: Restoration | undefined;
  guestPhotoRewards: boolean;
  onClaim: (setId: string) => void;
  onHobbyClaim: (setId: string) => void;
}): JSX.Element {
  const { open, tab } = collectionsBook.use();
  // The device-local snapshots, newest first (loaded when the book opens).
  const { list } = snaps.use();
  // The home wall holds at most FRAME_LIMIT framed snapshots; unframed ones then cannot be framed.
  const wallFull = list.filter((snap) => snap.framed).length >= FRAME_LIMIT;
  useEffect(() => {
    if (open) loadSnaps();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  // One sticker per game with its best grade, or none if never played.
  const book = stickers(bests);
  return (
    <>
      {open && (
        <Sheet
          title="Collections"
          onClose={() => setOpen(false)}
          closeLabel="Close"
          className="home-panel collections-panel"
          role="dialog"
          aria-label="Collections"
        >
          <div className="collections-tabs" role="group" aria-label="Pages">
            {COLLECTION_TABS.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tab === t}
                onClick={() => collectionsBook.set({ tab: t })}
              >
                {t}
              </button>
            ))}
          </div>
          {tab === "Catalog" && (
            <CollectionCatalog
              state={{
                visited,
                wardrobe,
                bests,
                finds,
                donations,
                crafts,
                cooking,
                farm,
                garden,
                fishJournal,
                photoAssignments,
                records,
                ...(restoration ? { restoration } : {}),
                ...(cabinetRestoration ? { cabinetRestoration } : {}),
              }}
              claimed={claimed}
              guestRewards={guestPhotoRewards}
              onClaim={onClaim}
              onHobbyClaim={onHobbyClaim}
            />
          )}
          {tab === "City finds" && (
            <CityFindJournal found={finds} donations={donations} />
          )}
          {tab === "Album" && (
            <div className="collections-page">
              <h3>
                Places · {visited.length} of {ALBUM_PLACES.length}
              </h3>
              <ul className="album-places" aria-label="Places visited">
                {visited.map((id) => (
                  <li key={id}>{ROOMS[id].name}</li>
                ))}
              </ul>
              <p className="album-left">
                {ALBUM_PLACES.length - visited.length > 0
                  ? `${ALBUM_PLACES.length - visited.length} places still to find.`
                  : "You've been everywhere!"}
              </p>
              <h3>
                Photo assignments · {photoAssignments.length}/
                {PHOTO_ASSIGNMENTS.length}
              </h3>
              {PHOTO_SETS.map(({ id, title }) => (
                <section key={id} aria-label={title}>
                  <h4>
                    {title}
                    {guestPhotoRewards
                      ? ` · ${PHOTO_SET_XP} Fame XP`
                      : " · Collection"}
                  </h4>
                  <ul className="closet-sets">
                    {PHOTO_ASSIGNMENTS.filter((entry) => entry.set === id).map(
                      (entry) => (
                        <li key={entry.id}>
                          <strong>{entry.title}</strong>{" "}
                          <small>{entry.clue}</small>
                          {photoAssignments.includes(entry.id) && (
                            <span className="set-done">Completed</span>
                          )}
                        </li>
                      ),
                    )}
                  </ul>
                </section>
              ))}
              <h3>Snapshots</h3>
              {list.length ? (
                <ul className="album-snaps" aria-label="Snapshots">
                  {list.map((s) => (
                    <li key={s.id ?? s.at}>
                      <img src={s.src} alt={`A snapshot at ${s.place}`} />
                      <button
                        type="button"
                        aria-label={`Frame snapshot at ${s.place}`}
                        aria-pressed={s.framed === true}
                        disabled={wallFull && !s.framed}
                        onClick={() => frameSnap(s, !s.framed)}
                      >
                        {s.framed ? "Framed" : "Frame at home"}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Take a photo anywhere and it lands here.</p>
              )}
            </div>
          )}
          {tab === "Crafts" && (
            <div className="collections-page">
              <CraftRecords crafts={crafts} />
            </div>
          )}
          {tab === "Recipes" && (
            <div className="collections-page">
              <RecipeRecords cooking={cooking} />
            </div>
          )}
          {tab === "Pets" && (
            <div className="collections-page">
              {pet ? (
                <>
                  <h3>{pet.name}</h3>
                  <PetTrainingRecord pet={pet} />
                </>
              ) : (
                <p>Adopt a pet at the zoo to begin your training journal.</p>
              )}
            </div>
          )}
          {tab === "Sets" && (
            <ul
              className="collections-page closet-sets"
              aria-label="Closet sets"
            >
              {CLOSET_SETS.map((set) => {
                const p = setProgress(set, wardrobe);
                const done = claimed.includes(set.id);
                return (
                  <li key={set.id}>
                    <strong>{set.label}</strong>{" "}
                    <small>
                      {p.owned} of {p.total} · {set.reward} coins
                    </small>
                    {done ? (
                      <span className="set-done">Claimed ★</span>
                    ) : (
                      <button
                        type="button"
                        disabled={!p.complete}
                        onClick={() => onClaim(set.id)}
                      >
                        {p.complete ? "Claim" : "Keep shopping"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {tab === "Crops" && (
            <div className="collections-page">
              <h3>Sunny Acres Farm</h3>
              <CropMasteryList
                ids={CROP_IDS}
                crops={CROPS}
                mastery={farm.mastery}
              />
              <h3>Community Garden</h3>
              <CropMasteryList
                ids={GARDEN_CROP_IDS}
                crops={GARDEN_CROPS}
                mastery={garden.mastery}
              />
            </div>
          )}
          {tab === "Fishing" && (
            <div className="collections-page">
              <p className="album-left">
                Full-power bite odds. Strike quickly when the bobber dips to
                land the fish.
              </p>
              {typedKeys(FISHING_SPOTS).map((spot) => {
                const config = FISHING_SPOTS[spot];
                const { caught, total } = fishProgress(fishJournal, spot);
                return (
                  <section key={spot} aria-label={config.name}>
                    <h3>
                      {config.name} · {caught}/{total}
                    </h3>
                    <ul
                      className="closet-sets"
                      aria-label={`${config.name} species`}
                    >
                      {config.species.map((fish) => {
                        const best = fishJournal[spot]?.[fish.name];
                        const odds = fullCastOdds(spot, fish);
                        return (
                          <li key={fish.name}>
                            <strong>{fish.name}</strong>
                            <small>
                              {odds < 0.08 ? "Rare · " : ""}
                              {(odds * 100).toFixed(1)}% bite chance
                              {fish.reach > 0 && ` · ${fish.reach} m+`}
                            </small>
                            <span
                              className={
                                best === undefined ? undefined : "set-done"
                              }
                            >
                              {best === undefined
                                ? "Undiscovered"
                                : `Best ${best} kg`}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
          {tab === "Stickers" && (
            <ul className="collections-page sticker-book" aria-label="Stickers">
              {book.map((s) => (
                <li key={s.game} data-grade={s.grade ?? "none"}>
                  <span className="sticker" aria-hidden="true">
                    {s.grade ?? "·"}
                  </span>
                  {s.label}
                  <span className="sr-only">
                    {s.grade ? `: grade ${s.grade}` : ": not played yet"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}
    </>
  );
}
