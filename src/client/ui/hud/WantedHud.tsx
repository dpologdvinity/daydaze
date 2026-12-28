// A live five-star readout for the player's active police response.
import { useEffect, useRef, useState } from "react";
import { MAX_STARS } from "../../../game/wanted/wanted.ts";
import { CloseIcon } from "../icons.tsx";
import { wantedHud } from "../../world/heat.ts";

export function WantedHud({ inCity }: { inCity: boolean }) {
  const { stars, inSight } = wantedHud.use();
  const [hidden, setHidden] = useState(false);
  const prevStars = useRef(stars);
  useEffect(() => {
    if (stars > prevStars.current) setHidden(false);
    prevStars.current = stars;
  }, [stars]);
  if (stars === 0) return null;
  if (hidden) {
    return (
      <button
        type="button"
        className="hud-restore-chip wanted-hud-chip"
        aria-label="Show wanted level"
        onClick={() => setHidden(false)}
      >
        {"★".repeat(stars)}
      </button>
    );
  }
  return (
    <p className="wanted-hud" role="status" aria-label="Wanted level">
      <strong aria-hidden="true">
        {"★".repeat(stars)}
        {"☆".repeat(MAX_STARS - stars)}
      </strong>
      <span className="wanted-label">
        {stars} of {MAX_STARS} stars
      </span>
      <span>
        {inCity ? (inSight ? "Police pursuit" : "Police searching") : "Wanted"}
      </span>
      <button
        type="button"
        className="popup-close wanted-hud-close"
        aria-label="Hide wanted level"
        onClick={() => setHidden(true)}
      >
        <CloseIcon />
      </button>
    </p>
  );
}
