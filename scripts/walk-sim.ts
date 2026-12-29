// Reproduce one click-to-walk with the game's fixed-step simulation.
// Usage: node --experimental-strip-types scripts/walk-sim.ts <room> <x,z> <x,z>
// (meters, room space; world coordinates for `city`). Exit 0 on arrival, 1 if
// short, 2 on invalid input. See scripts/README.md "Walking".
import { areaOf } from "../src/game/area.ts";
import {
  isRoomId,
  ROOMS,
  type RoomDefinition,
  type Spawn,
} from "../src/game/rooms.ts";
import type { Vec2 } from "../src/game/core/walk.ts";
import {
  createWalker,
  setTarget,
  SIM_STEP,
  stepWalker,
} from "../src/game/walker.ts";

/** Simulated seconds before the walk counts as timed out. */
const LIMIT = 60;
/** Meters from the target that counts as arrived. */
const ARRIVAL_RADIUS = 0.25;

/** Steps the walker at the game's fixed rate until it arrives, enters a portal,
 * stops (no target left: stuck) or hits LIMIT; `summary` says which. */
export function simulateWalk(room: RoomDefinition, spawn: Spawn, target: Vec2) {
  const area = areaOf(room);
  const walker = createWalker(spawn);
  setTarget(walker, area, target);
  let lastMove = 0;
  for (let step = 0; step * SIM_STEP < LIMIT; step++) {
    const time = step * SIM_STEP;
    const [x, z] = walker.pos;
    if (Math.hypot(x - target[0], z - target[1]) <= ARRIVAL_RADIUS) {
      return { arrived: true, summary: `arrived at ${time.toFixed(2)} s` };
    }
    if (!walker.target) break;
    const result = stepWalker(walker, area, null, SIM_STEP);
    if (result.moved) lastMove = (step + 1) * SIM_STEP;
    if (result.portal) {
      return {
        arrived: false,
        summary: `entered ${result.portal.id} at ${formatPoint(walker.pos)} after ${((step + 1) * SIM_STEP).toFixed(2)} s`,
      };
    }
  }
  const position = formatPoint(walker.pos);
  const summary = walker.target
    ? `timed out at ${position} after ${LIMIT} s`
    : `stuck at ${position} since ${lastMove.toFixed(2)} s`;
  return { arrived: false, summary };
}

/** `(x, z)` to three decimals. */
function formatPoint([x, z]: Vec2): string {
  return `(${x.toFixed(3)}, ${z.toFixed(3)})`;
}

/** Parses `x,z`; undefined unless both parts are finite numbers. */
function parsePoint(value: string | undefined): Vec2 | undefined {
  const parts = value?.split(",").map((part) => part.trim());
  if (parts?.length !== 2 || parts.some((part) => part === "")) return;
  const [x, z] = parts.map(Number);
  if (Number.isFinite(x) && Number.isFinite(z)) return [x, z];
}

/** The CLI minus process I/O: status 0 arrived, 1 fell short, 2 bad usage (message holds the usage text). */
export function runWalkSim(args: readonly string[]) {
  const [id, start, target] = args;
  const from = parsePoint(start);
  const to = parsePoint(target);
  if (args.length !== 3 || !isRoomId(id) || !from || !to) {
    return {
      status: 2,
      message:
        "Usage: node --experimental-strip-types scripts/walk-sim.ts <room> <x,z> <x,z>",
    };
  }
  const room = ROOMS[id];
  const result = simulateWalk(room, { ...room.spawn, position: from }, to);
  return {
    status: result.arrived ? 0 : 1,
    message: `${id} ${formatPoint(from)} to ${formatPoint(to)}: ${result.summary}`,
  };
}

if (import.meta.main) {
  const { status, message } = runWalkSim(process.argv.slice(2));
  if (status === 2) console.error(message);
  else console.log(message);
  process.exitCode = status;
}
