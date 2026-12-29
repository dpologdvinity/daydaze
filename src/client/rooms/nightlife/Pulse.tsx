// Pulse, the main dance club scene: assembles lights, beams, the LED floor, the
// mirror ball, NPCs, the dance-off sign and the floor hotspots from ./pulse/.
// The bartender's default onDrink pours a cocktail into the buzz system.

import { DanceOffSign } from "./pulse/DanceOffSign.tsx";
import type { MinigameId } from "../../../game/hotspots.ts";
import { hotspotsIn } from "../../../game/hotspots.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { Beams, type Beam } from "../shared/Beams.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { GamePad } from "../shared/GamePad.tsx";
import { LedFloor } from "../shared/LedFloor.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { ClubLights } from "./pulse/DanceFloor.tsx";
import { PulseMeshyDecor } from "./pulse/MeshyDecor.tsx";
import { MirrorBall, PulseSet } from "./pulse/Set.tsx";
import { PulseCrowd, PulseNpcs } from "./pulse/Npcs.tsx";
import { DANCE } from "./pulse/layout.ts";
import { drink } from "../../effects/drunk.ts";

// Beam sources: room-local [x, y, z] meters, color, and a sweep phase offset
// (radians) so the cones do not sweep in lockstep. These are the moving heads
// on the middle and rear trusses; they aim at `aim` below.
const BEAMS: readonly Beam[] = [
  { position: [-3.2, 3.8, -1], color: "#ff2f9a", phase: 0 },
  { position: [3.2, 3.8, -1], color: "#3fd8ff", phase: 2 },
  { position: [0, 3.8, -1], color: "#9b5cff", phase: 4 },
  { position: [-3.2, 3.8, 2.6], color: "#3fd8ff", phase: 1 },
  { position: [3.2, 3.8, 2.6], color: "#ff2f9a", phase: 3 },
];

// The bartender pours a free cocktail. `drink()` gates by age tier: at 13+ it
// serves a mocktail and the buzz stays 0; only 18+ servers absorb alcohol.
const orderCocktail = () => drink("cocktail");

/**
 * Pulse, the main dance club on Nightlife Row. `onGame` opens a minigame
 * from a floor hotspot; `onDrink` is the hook the bartender's tap calls, for
 * the drink and buzz system to wire in.
 */
export function Pulse({
  onPick,
  onGame,
  onDrink = orderCocktail,
}: {
  onPick: PickHandler;
  onGame: (game: MinigameId) => void;
  onDrink?: () => void;
}) {
  return (
    <>
      <color attach="background" args={["#030306"]} />
      <fog attach="fog" args={["#0a0618", 12, 30]} />
      <ClubLights />
      <Beams beams={BEAMS} aim={[0, 0.5]} />
      <Floor
        width={13}
        depth={14}
        center={[0, 0.5]}
        color="#2c2c34"
        texture={{ id: "brushed_concrete", scale: 0.4 }}
        low={{ metalness: 0.1, roughness: 0.5 }}
        mirror={0.25}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.pulse} color="#ff4fb3" />
      <LedFloor
        center={[DANCE.x, DANCE.y]}
        colors={["#d4106f", "#6a35d0", "#1fa0d0", "#2a22c0"]}
      />
      <PulseSet />
      <PulseMeshyDecor />
      <MirrorBall />
      <PulseNpcs onDrink={onDrink} />
      <DanceOffSign />
      <PulseCrowd />
      {hotspotsIn("pulse").map((spot) => (
        <GamePad key={spot.id} spot={spot} onGame={onGame} />
      ))}
    </>
  );
}
