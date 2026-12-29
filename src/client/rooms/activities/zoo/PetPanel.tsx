// The Zoo's pet-adoption corner: pick a husky, Shiba Inu, Labrador, cat or rabbit, name
// it and take it home. It then follows you everywhere (PetFollower) and
// sleeps at your apartment. The panel feeds and renames it too. The rules are
// in src/game/venues/outdoors/pet.ts; the saved pet reaches here through petDesk.

import { Panel } from "../../../ui/kit/index.ts";
import { useEffect, useState, type JSX } from "react";
import {
  adopt,
  canFeed,
  feed,
  happiness,
  isValidPetName,
  moodOf,
  PET_KINDS,
  PET_LABEL,
  type PetKind,
} from "../../../../game/venues/outdoors/pet.ts";
import {
  canPractice,
  practiceTrick,
  TRICKS,
  TRICK_LABEL,
  type Trick,
} from "../../../../game/hobbies/petTraining.ts";
import { playPetSound } from "../../../../audio/petSounds.ts";
import { PetTrainingRecord } from "../../../ui/panels/PetTrainingRecord.tsx";
import { cuePet, petDesk } from "./petDesk.ts";

/** Adopt a pet, then look after it. */
export function PetPanel(): JSX.Element {
  const { pet, act } = petDesk.use();
  const [kind, setKind] = useState<PetKind>("shibainu");
  const [name, setName] = useState("");
  const [rename, setRename] = useState("");
  // hunger shows by the second
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!pet)
    return (
      <Panel
        title="Pet adoption"
        className="game-panel"
        aria-label="Pet adoption"
      >
        <p className="game-call">
          Adopt a pet. It follows you everywhere and sleeps at your apartment.
        </p>
        <div className="game-row" role="group" aria-label="Pick a pet">
          {PET_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
            >
              {PET_LABEL[k]}
            </button>
          ))}
        </div>
        <label>
          Pet's name
          <input
            value={name}
            maxLength={16}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="game-main"
          disabled={!act || !isValidPetName(name.trim())}
          onClick={() => {
            if (!act) return;
            const adopted = adopt(kind, name, Date.now());
            if (!adopted) return;
            act(() => adopted);
            playPetSound(adopted.kind, "adopt");
          }}
        >
          Adopt {PET_LABEL[kind]}
        </button>
        <p className="game-call">
          Names are 2 to 16 letters, numbers, spaces, _ or -.
        </p>
      </Panel>
    );
  const practice = (trick: Trick) => {
    const at = Date.now();
    if (!act || !canPractice(pet.training, at)) return;
    act((p) =>
      p ? { ...p, training: practiceTrick(p.training, trick, at) } : p,
    );
    cuePet(trick);
    setNow(at);
  };
  return (
    <Panel title="Your pet" className="game-panel" aria-label="Your pet">
      <p className="game-score" aria-label="Pet">
        <span>
          {pet.name} the {PET_LABEL[pet.kind]}
        </span>
        <span>
          {moodOf(pet, now)} ({happiness(pet, now)}%)
        </span>
      </p>
      <div className="game-row">
        <button
          type="button"
          className="game-main"
          disabled={!canFeed(pet, now)}
          onClick={() => {
            const at = Date.now();
            if (!act || !canFeed(pet, at)) return;
            act((p) => (p ? feed(p, at) : p));
            playPetSound(pet.kind, "treat");
          }}
        >
          Give a treat
        </button>
      </div>
      <PetTrainingRecord pet={pet} />
      <div className="game-row" role="group" aria-label="Practice tricks">
        {TRICKS.map((trick) => (
          <button
            key={trick}
            type="button"
            disabled={!canPractice(pet.training, now) || !act}
            onClick={() => practice(trick)}
          >
            Practice {TRICK_LABEL[trick]}
          </button>
        ))}
      </div>
      <label>
        New name
        <input
          value={rename}
          maxLength={16}
          onChange={(e) => setRename(e.target.value)}
        />
      </label>
      <button
        type="button"
        disabled={!isValidPetName(rename.trim())}
        onClick={() => {
          act?.((p) => (p ? { ...p, name: rename.trim() } : p));
          setRename("");
        }}
      >
        Rename
      </button>
    </Panel>
  );
}
