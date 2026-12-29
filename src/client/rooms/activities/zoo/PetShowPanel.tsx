// A free, five-cue solo pet show; the saved skill determines the score for
// each correct command, and the ordinary game prize path pays Fame XP.
// The panel only runs the show; `./usePetShowCompletion.ts` commits the result
// and prize through the `complete` handler it installs in `./petDesk.ts`.
// Rules (cues, scoring, ribbons) are in `src/game/hobbies/petTraining.ts`.
import { useRef, useState, type JSX } from "react";
import {
  answerShowCue,
  beginPetShow,
  petRibbon,
  TRICKS,
  TRICK_LABEL,
  type PetShow,
  type Trick,
} from "../../../../game/hobbies/petTraining.ts";
import { historyFull } from "../../../../game/progression/hobbyHistory.ts";
import { account } from "../../../net/account.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { PetTrainingRecord } from "../../../ui/panels/PetTrainingRecord.tsx";
import { cuePet, petDesk, type ShowEntry } from "./petDesk.ts";

/** The solo show: the judge calls five tricks and the player answers each. */
export function PetShowPanel(): JSX.Element {
  const { pet, name, complete, accountBound } = petDesk.use();
  // The saved show history is at capacity and cannot take another until the
  // account sync catches up (guests are capped locally).
  const full = historyFull(pet?.training.showHistory, accountBound);
  const [show, setShow] = useState<PetShow | null>(null);
  // The entry being played, kept out of render state: it snapshots who and
  // which adoption started the show so a mid-show change can void it.
  const current = useRef<ShowEntry | null>(null);
  const start = () => {
    if (!pet || !complete || full) return;
    const next = beginPetShow(pet.training, Date.now(), crypto.randomUUID());
    current.current = {
      show: next,
      name,
      accountId: account.get().me?.id,
      kind: pet.kind,
      adoptedAt: pet.adoptedAt,
    };
    setShow(next);
  };
  // `seen` is the step the clicked button was rendered for; a stale click
  // (another step already scored) is ignored.
  const answer = (command: Trick, seen: number) => {
    const active = current.current;
    if (!active || !pet || !complete || active.show.step !== seen) return;
    // Name, account or adoption changed since entry: abandon the show rather
    // than award it to a different pet or player.
    if (
      active.name !== name ||
      active.accountId !== account.get().me?.id ||
      active.kind !== pet.kind ||
      active.adoptedAt !== pet.adoptedAt
    ) {
      current.current = null;
      setShow(null);
      return;
    }
    const next = answerShowCue(active.show, command);
    // a wrong command leaves the show unchanged (answerShowCue returns it)
    if (next === active.show) return;
    cuePet(command);
    current.current = { ...active, show: next };
    setShow(next);
    // the last cue answered: hand the finished show to the App to commit
    if (next.step === next.cues.length) complete(current.current);
  };
  const cue = show?.cues[show.step];
  return (
    <Panel title="Pet show" className="game-panel" aria-label="Pet show">
      {pet ? (
        <>
          <p className="game-call">
            {pet.name} · Follow the judge's five cues.
          </p>
          {show && cue ? (
            <>
              <p className="game-score">
                <span>
                  Trick {show.step + 1} of {show.cues.length}
                </span>
                <span>{show.score} / 100</span>
              </p>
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
              <button
                type="button"
                onClick={() => {
                  current.current = null;
                  setShow(null);
                }}
              >
                Leave show
              </button>
            </>
          ) : (
            <>
              {show && (
                <p className="game-score" role="status">
                  {petRibbon(show.score)} ribbon · {show.score} / 100
                </p>
              )}
              <PetTrainingRecord pet={pet} />
              {full && (
                <p role="status">
                  Reconnect to save your completed shows before entering
                  another.
                </p>
              )}
              <button
                className="game-main"
                type="button"
                onClick={start}
                disabled={!complete || full}
              >
                {show ? "Enter again" : "Enter free show"}
              </button>
            </>
          )}
        </>
      ) : (
        <p>Adopt a pet at the zoo before entering a show.</p>
      )}
    </Panel>
  );
}
