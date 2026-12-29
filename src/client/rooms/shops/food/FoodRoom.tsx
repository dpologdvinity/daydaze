// The seated diners the rebuilt food rooms share (real/RealFoodRoom.tsx):
// a fixed cast of looks on the venue's chairs. Part of the shops rooms (see
// ./README.md); chairs and tables come from src/game/seats.ts.
import type { Look } from "../../../../game/avatar/look.ts";
import type { RoomId } from "../../../../game/rooms.ts";
import {
  FOOD_CHAIR_HEIGHT,
  FOOD_DINERS,
  FOOD_TABLES,
} from "../../../../game/seats.ts";
import { Doll } from "../../../avatar/Doll.tsx";

/**
 * The cast of six looks, built from (skin, hair style, hair color, outfit,
 * outfit color) tuples with a shared lip, brow and shadow. Each room picks a
 * different pair by hashing its id, so the same room always seats the same two.
 */
const DINER_LOOKS: readonly Look[] = (
  [
    ["#f3d4c4", "mid-wavy", "#b77a3e", "blouse", "#e8e2ff"],
    ["#94603f", "braids", "#1b1014", "jeans", "#ff2f9a"],
    ["#c48d68", "sleek-bob", "#1b1014", "baby-tee-mini", "#3fe0d0"],
    ["#633c29", "curl-cloud", "#4a2a1c", "shorts", "#ffb02e"],
    ["#e6b48e", "shag", "#ff4fb3", "jeans", "#9b5cff"],
    ["#f3d4c4", "low-pony", "#f1d78f", "blouse", "#141018"],
  ] as const
).map(([skin, hairStyle, hairColor, outfit, outfitColor]) => ({
  skin,
  hairStyle,
  hairColor,
  outfit,
  outfitColor,
  lips: "lips-nude-pink-gloss",
  brows: "brows-feathered-honey",
  shadow: "#ffd1f0",
}));

/**
 * The regulars (`FOOD_DINERS`: one at the left table's west chair, one at the
 * right table's east chair) sitting facing across their tables. `room` seeds
 * which looks they wear.
 */
export function Diners({ room }: { room: RoomId }) {
  const base = [...room].reduce((h, c) => h + c.charCodeAt(0), 0);
  return (
    <>
      {FOOD_DINERS.map((d, i) => {
        const [x, z] = FOOD_TABLES[d.table];
        return (
          <group
            key={i}
            // a chair's height, less where a sitting doll's thighs come to
            position={[x + d.side * 0.75, FOOD_CHAIR_HEIGHT - 0.48, z]}
            rotation-y={(-d.side * Math.PI) / 2}
          >
            <Doll
              look={DINER_LOOKS[(base + i * 3) % DINER_LOOKS.length]}
              mood="sit"
              // facing across the table: one leans in, one talks
              hold={i % 2 ? "sit-chatting" : "sit-at-table"}
              seed={base + i}
            />
          </group>
        );
      })}
    </>
  );
}
