// Gemstone prospecting panel (#2489), shown in the rooms that hold a site (the
// forest trail and the marina). Each site shows today's three seams with a
// handwritten field note; the player sets a strike strength, cracks the stone
// out, names it from its clues, polishes it with the grit order its hardness
// calls for, and may set a cuttable gem in a pendant. All rules live in
// `src/game/hobbies/gemProspecting.ts`; this file only collects the inputs.
// Lazy-loaded by App.tsx.
import { useState } from "react";
import { Panel } from "../../../ui/kit/index.ts";
import type { RoomId } from "../../../../game/rooms.ts";
import {
  CLEAN_STRIKE,
  SEAMS_PER_DAY,
  SITES,
  SITE_IDS,
  VARIETIES,
  VARIETY_IDS,
  extract,
  gritPlan,
  identify,
  pendants,
  polish,
  polishedVarieties,
  seamId,
  setInPendant,
  specimenVariety,
  surveyNote,
  type GemJournal,
  type Grit,
  type SiteId,
  type VarietyId,
} from "../../../../game/hobbies/gemProspecting.ts";

/** The grit buttons, softest last. */
const GRITS: readonly Grit[] = ["coarse", "medium", "fine"];

/** A journal edit: the new journal (the same one when the edit was refused). */
type Edit = (journal: GemJournal | undefined) => GemJournal | undefined;

/** The clue sheet for a variety, shown next to a rough stone. */
function clues(id: VarietyId): string {
  const v = VARIETIES[id];
  return `Hardness ${v.hardness}, ${v.luster} shine, ${v.streak} streak${v.magnetic ? ", magnetic" : ""}`;
}

/** One dug seam: identify, polish, set. */
function Specimen({
  id,
  journal,
  onChange,
}: {
  id: string;
  journal: GemJournal | undefined;
  onChange: (edit: Edit) => void;
}) {
  const [guess, setGuess] = useState<VarietyId>(VARIETY_IDS[0]);
  const [grits, setGrits] = useState<Grit[]>([]);
  const [note, setNote] = useState("");
  const specimen = journal?.specimens[id];
  const variety = specimenVariety(id);
  if (!specimen || !variety) return null;
  const v = VARIETIES[variety];
  if (specimen.stage === 0)
    return (
      <div role="group" aria-label={`Rough stone ${id}`}>
        <p>
          Rough stone{specimen.chipped ? " (chipped)" : ""}: {clues(variety)}
        </p>
        <label>
          What is it?{" "}
          <select
            value={guess}
            onChange={(e) => {
              const picked = VARIETY_IDS.find((k) => k === e.target.value);
              if (picked) setGuess(picked);
            }}
          >
            {VARIETY_IDS.map((k) => (
              <option key={k} value={k}>
                {VARIETIES[k].name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            const right = guess === variety;
            setNote(
              right
                ? `Yes: ${v.name}.`
                : "Not quite. Compare hardness, shine and streak.",
            );
            onChange((j) => identify(j, id, guess));
          }}
        >
          Identify
        </button>
        <p role="status">{note}</p>
      </div>
    );
  if (specimen.stage === 1)
    return (
      <div role="group" aria-label={`${v.name} ${id}`}>
        <p>
          {v.name}: polish {gritPlan(variety).length} step(s).
          {grits.length ? ` So far: ${grits.join(", ")}.` : ""}
        </p>
        {GRITS.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGrits((cur) => [...cur, g])}
          >
            {g} grit
          </button>
        ))}
        <button
          type="button"
          disabled={!grits.length}
          onClick={() => {
            const ok = polish(journal, id, grits) !== journal;
            setNote(
              ok
                ? `${v.name} polished.`
                : "It dulled. Harder stones take coarser grit first, then finer.",
            );
            setGrits([]);
            onChange((j) => polish(j, id, grits));
          }}
        >
          Polish
        </button>
        <p role="status">{note}</p>
      </div>
    );
  return (
    <div role="group" aria-label={`${v.name} ${id}`}>
      <p>
        Polished {v.name}
        {specimen.set ? ", set in a pendant" : ""}.
      </p>
      {v.cuts && !specimen.set && (
        <button
          type="button"
          onClick={() => onChange((j) => setInPendant(j, id))}
        >
          Set in a pendant
        </button>
      )}
    </div>
  );
}

/**
 * Props: `room` (the room the player is in; nothing shows without a site),
 * `day` (whole days since the epoch, which picks today's seams), `journal`
 * (the saved specimens) and `onChange` (applies a journal edit to the save).
 */
export function ProspectingPanel({
  room,
  day,
  journal,
  onChange,
}: {
  room: RoomId;
  day: number;
  journal: GemJournal | undefined;
  onChange: (edit: Edit) => void;
}) {
  const [open, setOpen] = useState(false);
  const [strike, setStrike] = useState(55);
  const sites = SITE_IDS.filter((id: SiteId) => SITES[id].room === room);
  if (!sites.length) return null;
  if (!open)
    return (
      <Panel title="Prospecting" className="room-game-panel">
        <button type="button" onClick={() => setOpen(true)}>
          Prospect for gems
        </button>
      </Panel>
    );
  return (
    <Panel title="Prospecting" className="game-panel" aria-label="Prospecting">
      <button type="button" onClick={() => setOpen(false)}>
        Close prospecting
      </button>
      <label>
        Strike strength {strike} (clean between {CLEAN_STRIKE[0]} and{" "}
        {CLEAN_STRIKE[1]}){" "}
        <input
          type="range"
          min={0}
          max={100}
          value={strike}
          onChange={(e) => setStrike(Number(e.target.value))}
        />
      </label>
      {sites.map((site) => (
        <section key={site} aria-label={SITES[site].title}>
          <h3>{SITES[site].title}</h3>
          {Array.from({ length: SEAMS_PER_DAY }, (_, slot) => {
            const id = seamId(site, day, slot);
            return (
              <div key={id}>
                <p>{surveyNote(site, day, slot)}</p>
                {journal?.specimens[id] ? (
                  <Specimen id={id} journal={journal} onChange={onChange} />
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      onChange((j) => extract(j, site, day, slot, strike))
                    }
                  >
                    Dig here
                  </button>
                )}
              </div>
            );
          })}
        </section>
      ))}
      <p role="status">
        Polished: {polishedVarieties(journal).length} of {VARIETY_IDS.length}{" "}
        varieties · Pendants: {pendants(journal).length}
      </p>
    </Panel>
  );
}
