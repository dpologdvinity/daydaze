// The first-visit walkthrough: a name, a ready-made doll (or the closet),
// how to walk, the city map and where the games are, in five short cards. The
// doll step is a scrollable grid of starter looks (src/game/avatar/starterLooks.ts)
// with filters by build and hair texture.
// It never blocks the world: the card sits at the side, everything around it
// stays playable, and Skip ends it at any step. `App.tsx` shows it until the
// save's `onboarded` flag is set, which finishing or skipping does. The name is
// saved when the player leaves the name step with Next or Enter; Skip keeps the
// old name. Styles: `.onboarding*` in `../styles/menu.css`.

import { Panel, Button } from "../kit/index.ts";
import { useId, useState } from "react";
import type { Look } from "../../../game/avatar/look.ts";
import {
  HAIR_TEXTURES,
  STARTER_LOOKS,
  starterGroup,
  wearStarter,
  wearsStarter,
  type BuildFilter,
  type HairTexture,
} from "../../../game/avatar/starterLooks.ts";
import { isValidDisplayName } from "../../../game/save.ts";
import { LookChip } from "../wardrobe/LookChip.tsx";
import { requestCityMap } from "../state/cityMapRequest.ts";

/** The cards in order; `step` indexes into this. */
const STEPS = ["name", "look", "walk", "map", "game"] as const;

/** The walkthrough card; it owns only the step, name draft and filters. */
export function Onboarding({
  name,
  look,
  inCity,
  onName,
  onLook,
  onCustomize,
  onDone,
}: {
  /** The current display name, as the name field's starting value. */
  name: string;
  look: Look;
  /** Whether the city map can open from here (it's the city's map). */
  inCity: boolean;
  onName: (name: string) => void;
  onLook: (look: Look) => void;
  /** Opens the closet for a doll of the player's own. */
  onCustomize: () => void;
  /** Finished or skipped: never show it again. */
  onDone: () => void;
}) {
  // Unique prefix for the ids and radio-group name that tie labels together.
  const id = useId();
  const [step, setStep] = useState(0);
  // The name as typed; `onName` gets it only on leaving the name step.
  const [draft, setDraft] = useState(name);
  // The current card; any index past the end reads as the last card.
  const at = STEPS[step] ?? "game";
  const nameOk = isValidDisplayName(draft);
  // Next: commit the name on the first card, then advance.
  const next = () => {
    if (at === "name") onName(draft);
    setStep((s) => s + 1);
  };
  // Filters for the starter-look grid ("all" shows every build or hair texture).
  const [build, setBuild] = useState<BuildFilter>("all");
  const [texture, setTexture] = useState<HairTexture | "all">("all");
  const shown = starterGroup(STARTER_LOOKS, build, texture);

  return (
    <Panel
      title="Welcome to Daydaze"
      className="onboarding"
      role="dialog"
      // Non-modal on purpose: the world stays playable behind the card.
      aria-modal="false"
    >
      {at === "name" && (
        <>
          <h3>What should everyone call you?</h3>
          <label className="onboarding-field">
            Your name
            <input
              value={draft}
              maxLength={16}
              autoComplete="nickname"
              aria-describedby={`${id}-rule`}
              aria-invalid={!nameOk}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && nameOk) next();
              }}
            />
          </label>
          <p id={`${id}-rule`} className="onboarding-note">
            2 to 16 letters, digits, spaces, _ or -.
          </p>
        </>
      )}
      {at === "look" && (
        <>
          <h3>Pick a look</h3>
          <div className="onboarding-filters">
            <label>
              Build
              <select
                value={build}
                onChange={(e) =>
                  // Accept only known values so no cast is needed.
                  setBuild(
                    e.target.value === "feminine" ||
                      e.target.value === "masculine"
                      ? e.target.value
                      : "all",
                  )
                }
              >
                <option value="all">All</option>
                <option value="feminine">Feminine</option>
                <option value="masculine">Masculine</option>
              </select>
            </label>
            <label>
              Hair
              <select
                value={texture}
                onChange={(e) =>
                  setTexture(
                    HAIR_TEXTURES.find((t) => t.id === e.target.value)?.id ??
                      "all",
                  )
                }
              >
                <option value="all">All</option>
                {HAIR_TEXTURES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div
            className="onboarding-looks"
            role="radiogroup"
            aria-label="Starter looks"
          >
            {shown.map((preset) => (
              <label key={preset.label} className="onboarding-look">
                <input
                  type="radio"
                  name={`${id}-look`}
                  // Checked while the current look already wears this starter's pieces.
                  checked={wearsStarter(look, preset.look)}
                  onChange={() => onLook(wearStarter(look, preset.look))}
                />
                <LookChip look={preset.look} />
                <span>{preset.label}</span>
              </label>
            ))}
            {shown.length === 0 && (
              <p className="onboarding-note">
                No starter look has that mix. Try another filter, or customize.
              </p>
            )}
          </div>
          <Button
            type="button"
            className="onboarding-link"
            onClick={onCustomize}
          >
            <span>Customize in the closet</span>
          </Button>
        </>
      )}
      {at === "walk" && (
        <>
          <h3>Getting around</h3>
          <p>
            Click or tap the ground to walk there. On a keyboard, WASD or the
            arrow keys work too. Doors and gates take you inside.
          </p>
        </>
      )}
      {at === "map" && (
        <>
          <h3>City map</h3>
          <p>
            Downtown is only the start: Little Manila, Koreatown, Beachside, the
            Fairground and more. City map, in the Menu, takes you to any of
            them.
          </p>
          {inCity && (
            <Button
              type="button"
              className="onboarding-link"
              onClick={requestCityMap}
            >
              Open the city map
            </Button>
          )}
        </>
      )}
      {at === "game" && (
        <>
          <h3>Play something</h3>
          <p>
            Every venue has games: bowling at Glow Bowl, karaoke at the Karaoke
            Loft, Last Call at the Velvet Room bar. Each one pays coins and
            prizes, with fresh challenges every day.
          </p>
        </>
      )}
      <div className="onboarding-actions">
        <span className="onboarding-step">
          Step {step + 1} of {STEPS.length}
        </span>
        <Button type="button" onClick={onDone}>
          Skip
        </Button>
        {at === "game" ? (
          <Button
            type="button"
            variant="primary"
            className="onboarding-next"
            onClick={onDone}
          >
            Let's go
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            className="onboarding-next"
            disabled={at === "name" && !nameOk}
            onClick={next}
          >
            Next
          </Button>
        )}
      </div>
    </Panel>
  );
}
