// A free, five-cue solo pet show; the saved skill determines the score for
// each correct command, and the ordinary game prize path pays Fame XP.
import { useRef, useState, type JSX } from "react";
import {
  answerShowCue,
  beginPetShow,
  petRibbon,
  recordPetShow,
  TRICKS,
  TRICK_LABEL,
  type PetShow,
  type Trick,
} from "../../../game/petTraining.ts";
import { playSoundFile } from "../../../audio/soundFiles.ts";
import { Panel } from "../../ui/kit/index.ts";
import { award } from "../../ui/prizeDesk.ts";
import { PetTrainingRecord } from "../../ui/PetTrainingRecord.tsx";
import { cuePet, petDesk } from "./petDesk.ts";

export function PetShowPanel(): JSX.Element {
  const { pet, act } = petDesk.use();
  const [show, setShow] = useState<PetShow | null>(null);
  const current = useRef<PetShow | null>(null);
  const start = () => {
    if (!pet || !act) return;
    const next = beginPetShow(pet.training, Date.now());
    current.current = next;
    setShow(next);
  };
  const answer = (command: Trick, seen: number) => {
    const active = current.current;
    if (!active || !pet || !act || active.step !== seen) return;
    const next = answerShowCue(active, command);
    if (next === active) return;
    cuePet(command);
    current.current = next;
    setShow(next);
    if (next.step === next.cues.length) {
      act((p) =>
        p && p.adoptedAt === pet.adoptedAt && p.kind === pet.kind
          ? { ...p, training: recordPetShow(p.training, next) }
          : p,
      );
      void playSoundFile("pet-applause", 0.55);
      award("pet-show", next.score);
    }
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
              <button
                className="game-main"
                type="button"
                onClick={start}
                disabled={!act}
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
