// The Violet Hour room: a Manhattan-style cocktail room with a marble bar, a
// plum banquette corner, a reading nook, a small wooden floor where two
// women slow-dance, and NPCs. Drinks go through the buzz (18+ only).
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { Couple } from "../../avatar/Couple.tsx";
import { Doll } from "../../avatar/Doll.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { VioletShell } from "./violethour/Decor.tsx";
import { VioletVitrine } from "./violethour/MeshyDecor.tsx";
import { VioletNpcs } from "./violethour/Npcs.tsx";
import {
  BAR_CENTER_X,
  BAR_Z,
  CORNER_TABLE,
  DANCE,
} from "./violethour/layout.ts";
import { drink } from "../../effects/drunk.ts";
import { HdriLight } from "../shared/HdriLight.tsx";

/**
 * The Violet Hour, a lesbian bar with a small dance floor on Nightlife Row.
 * `onDrink` is the hook the bartender's tap calls, for the drink and buzz
 * system to wire in.
 */
// The bartender pours a free cocktail; the buzz system takes it from there.
const orderCocktail = () => drink("cocktail");

const COUPLE: readonly [Look, Look] = [
  {
    skin: "#c48d68",
    hairStyle: "mermaid",
    hairColor: "#7b4dff",
    lips: "lips-burgundy-cherry",
    brows: "brows-feathered-honey",
    outfit: "sequin-slip",
    outfitColor: "#9b5cff",
    shadow: "#d23cff",
  },
  {
    skin: "#633c29",
    hairStyle: "pixie",
    hairColor: "#1b1014",
    lips: "lips-nude-pink-gloss",
    brows: "brows-sculpted-espresso",
    outfit: "jeans",
    outfitColor: "#141018",
    shadow: "#ffd1f0",
  },
];

const SOLO: Look = {
  skin: "#f3d4c4",
  hairStyle: "shag",
  hairColor: "#ff4fb3",
  lips: "lips-hot-pink-glam",
  brows: "brows-y2k-thin",
  outfit: "baby-tee-mini",
  outfitColor: "#ff2f9a",
  shadow: "#ff2f9a",
};

/** Two women slow-dancing on the little floor, and one on her own. */
function DanceFloorPair() {
  return (
    <>
      <Couple
        a={COUPLE[0]}
        b={COUPLE[1]}
        center={[DANCE.x - 1.3, DANCE.y - 0.5]}
        facing={0.4}
        move="slow-dance"
      />
      <Doll
        look={SOLO}
        mood="dance"
        dance="hair-flip"
        seed={41}
        position={[DANCE.x + 1.7, 0, DANCE.y - 0.5]}
        rotation-y={-0.5}
      />
    </>
  );
}

export function VioletHour({
  onPick,
  onDrink = orderCocktail,
}: {
  onPick: PickHandler;
  onDrink?: () => void;
}) {
  return (
    <>
      <color attach="background" args={["#08030c"]} />
      <HdriLight file="aft_lounge" intensity={0.25} />
      <fog attach="fog" args={["#140818", 14, 32]} />
      <hemisphereLight args={["#b79adf", "#3a1a20", 0.22]} />
      <pointLight
        position={[BAR_CENTER_X, 2.6, BAR_Z + 1.4]}
        color="#ff9a56"
        intensity={5}
        distance={8}
      />
      <pointLight
        position={[DANCE.x, 2.7, DANCE.y]}
        color="#ffb070"
        intensity={4}
        distance={8}
      />
      <pointLight
        position={[CORNER_TABLE.x + 0.4, 1.8, CORNER_TABLE.z]}
        color="#ff9050"
        intensity={2.5}
        distance={5}
      />
      <Floor
        width={12}
        depth={12}
        center={[-0.5, 1]}
        color="#4a3c34"
        texture={{ id: "herringbone_parquet", scale: 0.5 }}
        matte
        roughness={0.7}
        envMapIntensity={0.4}
        low={{ metalness: 0, roughness: 0.7 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["violet-hour"]} color="#ffb070" />
      <VioletShell />
      <VioletVitrine />
      <DanceFloorPair />
      <VioletNpcs onDrink={onDrink} />
    </>
  );
}
