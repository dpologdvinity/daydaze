// The Runway Walk overlay: the shared routine card with the runway's wording,
// this week's theme (and how the outfit reads against it) before the walk, and
// the crowd's verdict and fit score after it.
import type { JSX } from "react";
import { gradeFor } from "../../../../game/economy/prizes.ts";
import { outfitRead, themeMatch } from "../../../../game/events/fashionShow.ts";
import { wearOf } from "../../../../game/avatar/wardrobe.ts";
import { themeNow } from "../../../city/events/eventClocks.ts";
import { ownLook } from "../../../ui/state/ownLook.ts";
import { RoutineCard } from "../gym/RoutinePanel.tsx";
import { runway, walk } from "./session.ts";
import { VoteStrip } from "./VoteStrip.tsx";

/**
 * Runway Walk's panel: the gym's routine card (`RoutineCard`, which is also
 * used for the floor routine), on the runway. Before a walk the banner reads
 * the live outfit against this week's theme; once one has started it shows the
 * theme fixed at the start. Online, `VoteStrip` appears alongside it while
 * other players walk.
 */
export function RunwayPanel(): JSX.Element {
  const { look } = ownLook.use();
  const { theme, counting, result } = walk.use();
  // before a walk, the live outfit against this week's theme
  const shown = theme ?? themeNow();
  const read = outfitRead(look ? themeMatch(wearOf(look), shown) : 0);
  return (
    <>
      <VoteStrip />
      <RoutineCard
        session={runway}
        words={{
          region: "Runway Walk",
          intro:
            "Eight cues down the runway and back: struts, poses and a twirl. Press as each ring closes.",
          begin: "Walk the runway",
          leave: "Step off the runway",
        }}
        banner={
          <p className="routine-theme" data-theme={shown.id}>
            <strong>This week: {shown.label}</strong>
            <span>{shown.blurb}</span>
            <span>Your outfit: {read}</span>
          </p>
        }
        result={
          counting ? (
            <p className="routine-result">Counting votes</p>
          ) : (
            result && (
              <p className="routine-result" data-fit-score={result.fit}>
                <span>
                  Crowd: {result.verdict.slay} Slay · {result.verdict.cute} Cute
                  · of {result.verdict.voters}
                </span>
                <span>Theme: {Math.round(result.match * 100)}% on theme</span>
                {result.runwayNight && <span>Runway night: double prize</span>}
                <strong>
                  Fit {result.fit} · {gradeFor("fit-check", result.fit)}
                </strong>
              </p>
            )
          )
        }
      />
    </>
  );
}
