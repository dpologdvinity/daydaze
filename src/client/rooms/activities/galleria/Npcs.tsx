// The Starlight Galleria's people: clerks at the doors of the stores that sell
// (a tap opens the shop), food court cashiers (a tap hands over the next menu
// item), two shoppers strolling an ellipse round the hall, one on the balcony
// and diners at the tables.

import { useFrame } from "@react-three/fiber";
import { useRef, type JSX } from "react";
import type * as THREE from "three";
import type {
  DialogueContext,
  DialogueRole,
} from "../../../../game/dialogue/types.ts";
import { FOOD_VENUES } from "../../../../game/food/venues.ts";
import {
  clerkSpot,
  shopperAt,
  DINER_SEATS,
  STALL_X,
  STALLS,
  STORES,
  TABLE_SEATS,
} from "../../../../game/venues/outdoors/galleria.ts";
import type { Look } from "../../../../game/avatar/look.ts";
import { turnToward } from "../../../../game/venues/outdoors/creature.ts";
import { Doll } from "../../../avatar/Doll.tsx";
import { useServiceStatus } from "../../../city/weather/daylight.ts";
import { holdItem } from "../../../food/store.ts";
import { useReducedMotion } from "../../../motion.ts";
import { openShop } from "../../../ui/state/shopRequest.ts";
import { CrowdFigure } from "../../shared/CrowdFigure.tsx";
import { TalkingNpc } from "../../shared/TalkingNpc.tsx";
import { VenueChats } from "../../shared/VenueChats.tsx";

/** Dialogue context: the venue key picks the galleria lines. */
const CONTEXT: DialogueContext = {
  venue: "galleria",
  neighborhood: "beachside",
};

/** The dialogue role for each store's clerk by store id (others fall back to cashier). */
const CLERK_ROLES: Record<string, DialogueRole> = {
  glitterbox: "cashier",
  "gloss-glow": "nail-tech",
  "curl-chrome": "stylist",
  "platform-palace": "cashier",
  "track-99": "dj",
};

/** The mall's looks, cycled across clerks, stall staff, strollers and the balcony shopper. */
const LOOKS: readonly Look[] = [
  {
    skin: "#f3d4c4",
    hairStyle: "mermaid",
    hairColor: "#f1d78f",
    lips: "lips-hot-pink-glam",
    brows: "brows-y2k-thin",
    outfit: "baby-tee-mini",
    outfitColor: "#ff2f9a",
    shadow: "#ff2f9a",
  },
  {
    skin: "#633c29",
    hairStyle: "coils",
    hairColor: "#1b1014",
    lips: "lips-burgundy-cherry",
    brows: "brows-sculpted-espresso",
    outfit: "jeans",
    outfitColor: "#3fe0d0",
    shadow: "#3fe0d0",
  },
  {
    skin: "#e6b48e",
    hairStyle: "low-pony",
    hairColor: "#4a2a1c",
    lips: "lips-nude-pink-gloss",
    brows: "brows-feathered-honey",
    outfit: "blouse",
    outfitColor: "#e8e2ff",
    shadow: "#ffd1f0",
  },
  {
    skin: "#c48d68",
    hairStyle: "shag",
    hairColor: "#7b4dff",
    lips: "lips-90s-caramel-ombre",
    brows: "brows-fox-snatched",
    outfit: "flares",
    outfitColor: "#ffb02e",
    shadow: "#ffb02e",
  },
  {
    skin: "#94603f",
    hairStyle: "top-knot",
    hairColor: "#1b1014",
    lips: "lips-hot-pink-glam",
    brows: "brows-y2k-thin",
    outfit: "tracksuit-y2k",
    outfitColor: "#9b5cff",
    shadow: "#7b4dff",
  },
  {
    skin: "#f3d4c4",
    hairStyle: "pigtails",
    hairColor: "#ff4fb3",
    lips: "lips-hot-pink-glam",
    brows: "brows-y2k-thin",
    outfit: "shorts",
    outfitColor: "#e8e2ff",
    shadow: "#ffd1f0",
  },
];

/**
 * A shopper strolling an ellipse round the hall (`shopperAt` in the venue file
 * gives the pose by time and `index`, slowing at the shops). With reduced
 * motion she stands at her starting pose. Writes into reused refs, so nothing
 * is allocated per frame.
 */
function Stroller({ look, index }: { look: Look; index: number }) {
  const calm = useReducedMotion();
  const ref = useRef<THREE.Group>(null);
  // the latest pose from shopperAt, and the walk speed the Doll animates by
  const pose = useRef({ x: 0, z: 0, yaw: 0, speed: 0 });
  const walk = useRef({ speed: 0 });
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    shopperAt(index, calm ? 0 : clock.elapsedTime, pose.current);
    const { x, z, yaw, speed } = pose.current;
    walk.current.speed = calm ? 0 : speed;
    g.position.set(x, 0, z);
    g.rotation.y =
      g.visible && !calm ? turnToward(g.rotation.y, yaw, dt * 5) : yaw;
    g.visible = true; // hidden until the first pose so she never flashes at the origin
  });
  return (
    <group ref={ref} visible={false}>
      <Doll look={look} mood="idle" walk={walk} seed={310 + index} />
    </group>
  );
}

/** Shoppers taking a break at the food court tables (two seats, `DINER_SEATS`). */
const DINER_LOOKS: readonly Look[] = [
  {
    skin: "#94603f",
    hairStyle: "long-curly",
    hairColor: "#1b1014",
    lips: "lips-burgundy-cherry",
    brows: "brows-sculpted-espresso",
    outfit: "blouse",
    outfitColor: "#e8e2ff",
    shadow: "#d23cff",
  },
  {
    skin: "#f3d4c4",
    hairStyle: "bob",
    hairColor: "#ff4fb3",
    lips: "lips-hot-pink-glam",
    brows: "brows-y2k-thin",
    outfit: "baby-tee-mini",
    outfitColor: "#3fe0d0",
    shadow: "#3fe0d0",
  },
];

/**
 * Every NPC in the mall, or none while the mall is closed (`useServiceStatus`).
 * Clerks stand at the doors of the stores that sell (a tap opens the shop). Stores without a shop get no clerk; a food stall whose
 * venue is missing from FOOD_VENUES is skipped. Each stall cycles through its
 * menu, one item per tap, for as long as this stays mounted.
 */
export function GalleriaNpcs(): JSX.Element {
  const served = useRef<Record<string, number>>({});
  const closed = useServiceStatus("galleria");
  if (closed) return <></>;
  return (
    <>
      {STORES.map((store, i) => {
        const [x, z] = clerkSpot(store);
        const shop = store.shop;
        // only the stores that sell have a clerk at the door
        if (!shop) return null;
        return (
          <TalkingNpc
            key={store.id}
            name={store.name}
            role={CLERK_ROLES[store.id] ?? "cashier"}
            look={LOOKS[i % LOOKS.length]}
            mood="idle"
            at={[x + 0.9, 0, z]}
            rot={0}
            seed={181 + i}
            greet={i === 0}
            context={CONTEXT}
            onTap={() => openShop(shop, store.name, "galleria")}
          />
        );
      })}
      {STALLS.map((stall, i) => {
        const venue = FOOD_VENUES.find((v) => v.id === stall.venue);
        if (!venue) return null;
        return (
          <TalkingNpc
            key={stall.venue}
            name={venue.name}
            role="snack-cashier"
            look={LOOKS[(i + 3) % LOOKS.length]}
            mood="idle"
            at={[STALL_X + 0.3, 0, stall.z]}
            rot={-Math.PI / 2}
            seed={190 + i}
            situation="action-ordering"
            context={CONTEXT}
            onTap={() => {
              const n = served.current[venue.id] ?? 0;
              holdItem(venue.menu[n % venue.menu.length]);
              served.current[venue.id] = n + 1;
            }}
          />
        );
      })}
      {[0, 1].map((index) => (
        <Stroller
          key={index}
          look={LOOKS[(index * 2 + 1) % LOOKS.length]}
          index={index}
        />
      ))}
      {/* a shopper on the balcony over the stores (balcony top 4.2 m, so she stands at y 4.35) */}
      {[-2].map((x, i) => (
        <group key={x} position={[x, 4.35, -8.2]} rotation-y={0}>
          <CrowdFigure look={LOOKS[(i + 2) % LOOKS.length]} seed={195 + i} />
        </group>
      ))}
      <VenueChats room="galleria" />
      {DINER_SEATS.map((seat, i) => {
        const { at, facing } = TABLE_SEATS[seat];
        return (
          <group
            key={seat}
            // a chair's height, less where a sitting doll's thighs come to
            position={[at[0], 0.45 - 0.48, at[1]]}
            rotation-y={Math.atan2(facing[0] - at[0], facing[1] - at[1])}
          >
            <Doll
              look={DINER_LOOKS[i % DINER_LOOKS.length]}
              mood="sit"
              seed={241 + i}
            />
          </group>
        );
      })}
    </>
  );
}
