// Resolves the local high meter into a small adult-only offline game assist.
// Read by the bowling, karaoke and minigolf sessions in `../rooms/`; the rule
// itself is `highAssist` in `src/game/effects/minigameModifiers.ts`.
import { highAssist } from "../../game/effects/minigameModifiers.ts";
import { getMeters } from "./high.ts";
import { ADULT_OK } from "../adult.ts";
import { ONLINE } from "../net/session.ts";

/** The 0..1 assist right now: the high level at 18+ offline, else 0 (never online or at 13+). */
export const minigameAssist = (): number =>
  highAssist(getMeters().high.level, ADULT_OK, ONLINE);
