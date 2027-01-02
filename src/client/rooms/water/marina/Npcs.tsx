// Starboard Marina's people: Coral at the yacht club bar (a tap pours a
// cocktail through `drink()`, which is age-gated: below the 18+ tier it is a
// soft drink and no drunk effect applies), Nalu on the dock, a party dancing
// on the Golden Hour's deck and a regular on the benches. Placed in the
// Marina's coordinates from `src/game/venues/water/marina.ts`; used by
// `../Marina.tsx`.

import type { JSX } from "react";
import type { DialogueContext } from "../../../../game/dialogue/types.ts";
import type { Look } from "../../../../game/avatar/look.ts";
import {
  ANGLER_SPOTS,
  BAR,
  BENCH_SEATS,
  DOCK,
  HARBORMASTER,
  YACHTS,
} from "../../../../game/venues/water/marina.ts";
import { contestOn } from "../../../../game/events/contests.ts";
import { contestClock } from "../../../city/events/eventClocks.ts";
import { drink } from "../../../effects/drunk.ts";
import { CrowdFigure } from "../../shared/CrowdFigure.tsx";
import { TalkingNpc } from "../../shared/TalkingNpc.tsx";
import { VenueChats } from "../../shared/VenueChats.tsx";

// Dialogue context for every NPC here (lines are in `src/game/dialogue/`).
const CONTEXT: DialogueContext = {
  venue: "marina",
  neighborhood: "beachside",
};

// Looks for Coral the bartender and Nalu the dockhand.
const BARTENDER_LOOK: Look = {
  skin: "#c48d68",
  hairStyle: "sleek-bob",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#e8e2ff",
  shadow: "#3fe0d0",
};

const DOCKHAND_LOOK: Look = {
  skin: "#94603f",
  hairStyle: "low-pony",
  hairColor: "#4a2a1c",
  lips: "lips-nude-pink-gloss",
  brows: "brows-feathered-honey",
  outfit: "shorts",
  outfitColor: "#3fe0d0",
  shadow: "#3fe0d0",
};

// Look for Maren the harbormaster on the landing beside the long dock.
const HARBORMASTER_LOOK: Look = {
  skin: "#d8a484",
  hairStyle: "sleek-bob",
  hairColor: "#3b2314",
  lips: "lips-rose-velvet",
  brows: "brows-sculpted-espresso",
  outfit: "blouse",
  outfitColor: "#1e3a5f",
  shadow: "#ffb02e",
};

// Handwritten fictional anglers standing along the cross dock during a derby.
const ANGLERS: readonly { name: string; look: Look }[] = (
  [
    ["Marge", "#e5b89a", "buns", "#c9c4be", "blouse", "#f28482"],
    ["Tomasz", "#d4a688", "crop", "#5a3c28", "shorts", "#4a6fa5"],
    ["Nadia", "#6b4226", "coils", "#1b1014", "shorts", "#3fe0d0"],
    ["Jun-ho", "#e8c4a8", "crop", "#1b1014", "blouse", "#8ab17d"],
    ["Rosa", "#c0845c", "low-pony", "#2a1610", "shorts", "#f4a261"],
  ] as const
).map(
  ([name, skin, hairStyle, hairColor, outfit, outfitColor]): {
    name: string;
    look: Look;
  } => ({
    name,
    look: {
      skin,
      hairStyle,
      hairColor,
      outfit,
      outfitColor,
      lips: "lips-nude-pink-gloss",
      brows: "brows-feathered-honey",
      shadow: "#3fe0d0",
    },
  }),
);

/** The two partiers on the Golden Hour's deck (the second also stands in as
 * the regular on the benches): built from [skin, hair style, hair color,
 * outfit, outfit color] rows. */
const PARTY: readonly Look[] = (
  [
    ["#f3d4c4", "mermaid", "#f1d78f", "sequin-slip", "#ffb02e"],
    ["#633c29", "coils", "#1b1014", "mini", "#ff2f9a"],
  ] as const
).map(([skin, hairStyle, hairColor, outfit, outfitColor]) => ({
  skin,
  hairStyle,
  hairColor,
  outfit,
  outfitColor,
  lips: "lips-hot-pink-glam",
  brows: "brows-y2k-thin",
  shadow: "#ffd1f0",
}));

/** The yacht club's bartender, a dockhand on the long dock, the harbormaster,
 * a party dancing on the biggest yacht's deck, and five anglers along the cross
 * dock while a Marina Derby window is open. */
export function MarinaNpcs(): JSX.Element {
  const golden = YACHTS[1];
  const derbyOpen = contestOn("marina-derby", contestClock());
  return (
    <>
      <VenueChats room="marina" />
      <TalkingNpc
        name="Coral"
        role="bartender"
        look={BARTENDER_LOOK}
        mood="dance"
        dance="bartending"
        at={[(BAR.x0 + BAR.x1) / 2, 0, BAR.z0 - 0.6]}
        rot={0}
        seed={251}
        situation="action-ordering"
        context={CONTEXT}
        onTap={() => drink("cocktail")}
      />
      <TalkingNpc
        name="Nalu"
        role="regular"
        look={DOCKHAND_LOOK}
        mood="idle"
        at={[DOCK.x1 - 0.4, 0, -2]}
        rot={-Math.PI / 2}
        seed={252}
        greet
        context={CONTEXT}
      />
      <TalkingNpc
        name="Maren"
        role="harbormaster"
        look={HARBORMASTER_LOOK}
        mood="idle"
        at={[HARBORMASTER[0], 0, HARBORMASTER[1]]}
        rot={-Math.PI / 2}
        seed={260}
        greet
        context={CONTEXT}
      />
      {derbyOpen &&
        ANGLER_SPOTS.map((spot, i) => {
          const angler = ANGLERS[i];
          if (!angler) return null;
          return (
            <group key={angler.name}>
              <TalkingNpc
                name={angler.name}
                role="angler"
                look={angler.look}
                mood="idle"
                at={[spot[0], 0, spot[1]]}
                rot={Math.PI}
                seed={261 + i}
                context={CONTEXT}
              />
              {/* Simple fishing rod angled out over the water (-z). */}
              <mesh
                position={[spot[0] + 0.28, 1.35, spot[1] - 0.65]}
                rotation-x={-0.75}
              >
                <cylinderGeometry args={[0.01, 0.02, 2.0, 6]} />
                <meshStandardMaterial color="#1c1c2a" />
              </mesh>
            </group>
          );
        })}
      {PARTY.map((look, i) => (
        <group
          key={i}
          // up on the yacht's foredeck, a little above the water
          position={[golden.at[0] + (i ? 0.6 : -0.6), 0.45, golden.at[1] - 2.6]}
          rotation-y={i ? -0.6 : 0.6}
        >
          <CrowdFigure look={look} dance seed={253 + i} />
        </group>
      ))}
      {/* a regular out on the benches, watching the boats */}
      <group position={[BENCH_SEATS[3][0], 0, BENCH_SEATS[3][1] - 0.9]}>
        <CrowdFigure look={PARTY[1]} seed={256} />
      </group>
    </>
  );
}
