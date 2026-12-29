// The dance picker shown while the Dance mood is on: styles, the moves of the
// chosen style, and social emotes; plus the pose and sit hold picker. Both are
// rows of `Chips` radiogroups (arrow keys move between chips) lazy-loaded by
// `hud/Overlay.tsx` into the dock. Move ids and groups: `src/game/dance/`.
import { useState } from "react";
import {
  DANCE_GROUPS,
  groupForMove,
  movesOfGroup,
  type DanceGroupId,
} from "../../../game/dance/groups.ts";
import {
  PICKER_EMOTES,
  stillClipsOf,
  type DanceMoveId,
} from "../../../game/dance/moves.ts";
import { Chips } from "../controls.tsx";

/**
 * The dance moves, shown while the Dance mood is on: a row of styles, then
 * the moves of the chosen style (it opens on the style of the move in play),
 * and a row of social emotes under them (wave, bow, nod, shrug...), which
 * play the same way. Keyboard: Tab, then Space or Enter.
 */
export function DancePicker({
  move,
  onPick,
}: {
  move: DanceMoveId;
  onPick: (move: DanceMoveId) => void;
}) {
  // the style on show: the one she picked, else the one the move in play is in
  const [shown, setShown] = useState<DanceGroupId | null>(null);
  const group = shown ?? groupForMove(move);
  return (
    <div className="dance-picker">
      <Chips
        label="Dance style"
        options={DANCE_GROUPS}
        value={group}
        onPick={setShown}
      />
      <Chips
        label="Dance move"
        options={movesOfGroup(group)}
        value={move}
        onPick={onPick}
      />
      {PICKER_EMOTES.length > 0 && (
        <Chips
          label="Emote"
          options={PICKER_EMOTES}
          value={move}
          onPick={onPick}
        />
      )}
    </div>
  );
}

/**
 * Held poses for the Pose and Sit moods: the built one ("Classic"), then the
 * motion-capture stills for `kind`. `hold` is the chosen id.
 */
export function HoldPicker({
  kind,
  hold,
  onPick,
}: {
  kind: "pose" | "sit";
  hold: string;
  onPick: (hold: string) => void;
}) {
  const options = [
    { id: "built", label: "Classic" },
    ...stillClipsOf(kind).map((c) => ({ id: c.id, label: c.label })),
  ];
  return (
    <div className="dance-picker">
      <Chips
        label={kind === "pose" ? "Pose" : "Sitting pose"}
        options={options}
        value={hold}
        onPick={onPick}
      />
    </div>
  );
}
