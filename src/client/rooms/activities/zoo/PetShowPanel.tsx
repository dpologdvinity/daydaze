// A free five-cue solo pet show with selectable routines and a three-lane
// agility course. Scored runs reuse the existing pet show receipt and Fame XP;
// practice is a safe rehearsal without a prize or persistent completion.
import { useRef, useState, type JSX } from "react";
import {
  petRibbon,
  TRICKS,
  TRICK_LABEL,
  type Trick,
} from "../../../../game/hobbies/petTraining.ts";
import {
  gateFor,
  LANES,
  LANE_LABEL,
  performPetRoutineCue,
  ROUTINE_IDS,
  ROUTINE_LABEL,
  startPetRoutine,
  steerPetRoutine,
  type PetRoutine,
  type PetRoutineId,
} from "../../../../game/hobbies/petAgility.ts";
import type { PetSave } from "../../../../game/venues/outdoors/pet.ts";
import type { PetAccessory } from "../../../../game/hobbies/petAccessories.ts";
import { historyFull } from "../../../../game/progression/hobbyHistory.ts";
import { account } from "../../../net/account.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { PetTrainingRecord } from "../../../ui/panels/PetTrainingRecord.tsx";
import {
  choosePetAccessory,
  cuePet,
  petDesk,
  type ShowEntry,
} from "./petDesk.ts";

type Entry = { run: PetRoutine; owner: ShowEntry; practice: boolean };

/** A hidden or stale entry never becomes another player/adoption's result. */
function entryMatches(
  entry: Entry,
  pet: PetSave | null,
  name: string,
  accountId: string | undefined,
): boolean {
  return (
    pet !== null &&
    entry.owner.name === name &&
    entry.owner.accountId === accountId &&
    entry.owner.kind === pet.kind &&
    entry.owner.adoptedAt === pet.adoptedAt
  );
}

/** The entry ref rejects stale cues and changes of player or adoption. */
export function PetShowPanel(): JSX.Element {
  const { pet, name, complete, accountBound, act } = petDesk.use();
  const accountId = account.use().me?.id;
  const full = historyFull(pet?.training.showHistory, accountBound);
  const [mode, setMode] = useState<PetRoutineId>("classic");
  const [entry, setEntry] = useState<Entry | null>(null);
  const current = useRef<Entry | null>(null);
  const display = (next: Entry | null) => {
    current.current = next;
    setEntry(next);
  };
  const start = (practice: boolean) => {
    if (!pet || (!practice && (!complete || full))) return;
    const run = startPetRoutine(
      pet.training,
      mode,
      Date.now(),
      crypto.randomUUID(),
    );
    display({
      run,
      practice,
      owner: {
        show: run.show,
        name,
        accountId: account.get().me?.id,
        kind: pet.kind,
        adoptedAt: pet.adoptedAt,
      },
    });
  };
  /** Scored and practice entries both stop before touching another player's pet. */
  const activeAt = (seen: number): Entry | null => {
    const active = current.current;
    if (!active || active.run.show.step !== seen) return null;
    const latest = petDesk.get();
    if (!entryMatches(active, latest.pet, latest.name, account.get().me?.id)) {
      display(null);
      return null;
    }
    return active;
  };
  const steer = (direction: -1 | 1, seen: number) => {
    const active = activeAt(seen);
    if (!active) return;
    const run = steerPetRoutine(active.run, direction);
    if (run !== active.run) display({ ...active, run });
  };
  const answer = (command: Trick, seen: number) => {
    const active = activeAt(seen);
    if (!active || (!active.practice && !complete)) return;
    const run = performPetRoutineCue(active.run, command);
    if (run === active.run) return;
    cuePet(command);
    const owner = { ...active.owner, show: run.show };
    display({ ...active, run, owner });
    if (!active.practice && run.show.step === run.show.cues.length)
      complete?.(owner);
  };
  const shownEntry =
    entry && entryMatches(entry, pet, name, accountId) ? entry : null;
  const run = shownEntry?.run;
  const show = run?.show;
  const cue = show?.cues[show.step];
  const gate = run ? gateFor(run) : undefined;
  return (
    <Panel title="Pet show" className="game-panel" aria-label="Pet show">
      {pet ? (
        <>
          <p className="game-call">
            {pet.name} ·{" "}
            {run && cue
              ? ROUTINE_LABEL[run.mode]
              : "Choose a routine or guide a garden course."}
          </p>
          {run && show && cue ? (
            <>
              <p className="game-score">
                <span>
                  {gate ? "Gate" : "Trick"} {show.step + 1} of{" "}
                  {show.cues.length}
                </span>
                <span>{show.score} / 100</span>
              </p>
              {gate && (
                <>
                  <p className="game-call">
                    {gate.label} · {LANE_LABEL[gate.lane]} lane
                  </p>
                  <div
                    className="pet-agility-lanes"
                    role="group"
                    aria-label="Agility lanes"
                  >
                    {LANES.map((lane) => (
                      <div
                        key={lane}
                        data-gate={gate.lane === lane}
                        data-pet={run.lane === lane}
                        className="pet-agility-lane"
                      >
                        <strong>{LANE_LABEL[lane]}</strong>
                        <span>
                          {gate.lane === lane ? gate.label : "Clear lane"}
                        </span>
                        <span className="pet-agility-marker">
                          {run.lane === lane ? pet.name : "·"}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="game-row" role="group" aria-label="Steer pet">
                    <button
                      type="button"
                      disabled={run.lane === 0}
                      onClick={() => steer(-1, show.step)}
                    >
                      Move left
                    </button>
                    <button
                      type="button"
                      disabled={run.lane === 2}
                      onClick={() => steer(1, show.step)}
                    >
                      Move right
                    </button>
                  </div>
                  <p className="game-call">
                    Guide to the gate lane, then give the cue. A missed gate is
                    a safe pass.
                  </p>
                </>
              )}
              <p className="game-call">Judge's cue: {TRICK_LABEL[cue]}</p>
              <div className="game-row" role="group" aria-label="Give a cue">
                {TRICKS.map((trick) => (
                  <button
                    type="button"
                    key={trick}
                    onClick={() => answer(trick, show.step)}
                  >
                    {TRICK_LABEL[trick]}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => display(null)}>
                Leave show
              </button>
            </>
          ) : (
            <>
              {show && (
                <p className="game-score" role="status">
                  {shownEntry?.practice
                    ? "Practice complete"
                    : `${petRibbon(show.score)} ribbon`}{" "}
                  · {show.score} / 100
                </p>
              )}
              <div
                className="pet-routine-picker"
                role="group"
                aria-label="Choose a routine"
              >
                {ROUTINE_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={mode === id}
                    onClick={() => setMode(id)}
                  >
                    {ROUTINE_LABEL[id]}
                  </button>
                ))}
              </div>
              {mode === "agility" && (
                <p className="game-call">
                  Five garden gates. Steer and cue your pet at your own pace, or
                  enter for a ribbon.
                </p>
              )}
              {mode === "agility" && (
                <button type="button" onClick={() => start(true)}>
                  Practice course
                </button>
              )}
              {full && (
                <p role="status">
                  Reconnect to save your completed shows before entering
                  another.
                </p>
              )}
              <button
                className="game-main"
                type="button"
                onClick={() => start(false)}
                disabled={!complete || full}
              >
                {show ? "Enter again" : "Enter free show"}
              </button>
              <PetTrainingRecord
                pet={pet}
                {...(act
                  ? {
                      onEquip: (id: PetAccessory | null) =>
                        choosePetAccessory(pet, id),
                    }
                  : {})}
              />
            </>
          )}
        </>
      ) : (
        <p>Adopt a pet at the zoo before entering a show.</p>
      )}
    </Panel>
  );
}
