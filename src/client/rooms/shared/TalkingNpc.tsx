// The standard talking NPC: a doll (or a cheap CrowdFigure) that steps around
// her station when she stands (useWander), with an invisible
// tap cylinder, a speech bubble for six seconds, and lines from pickLine for
// its role. Remembers its recent lines so taps rarely repeat; greets once per
// mount, as a stranger, a regular or someone back from afar by what it
// remembers of the player (game/social/npcMemory.ts), and uses their name once it
// knows them. The lines are handwritten banks in `src/game/dialogue/`, loaded
// lazily on the first tap or greeting. Shop staff go off duty with the venue's
// service hours (`ScheduledNpc`). Every venue and shop uses this one.

import {
  isServiceId,
  type ServiceId,
} from "../../../game/city/crowd/schedules.ts";
import {
  cityTimeOfDay,
  serviceIsOpen,
  useServiceStatus,
} from "../../city/weather/daylight.ts";
import { stateSituation } from "../../../game/effects/buzz.ts";
import {
  stageNight,
  stageSituation,
} from "../../../game/events/festivals/stageNight.ts";
import { activeTier } from "../../../game/core/age.ts";
import { readCityDateSnapshot } from "../../city/weather/season.ts";
import { PRIDE_CLUBS, prideNightOn } from "../../../game/events/prideNight.ts";
import { isRoomId, type RoomId } from "../../../game/rooms.ts";
import { dayOf } from "../../../game/economy/challenges.ts";
import {
  greetingFor,
  nameFor,
  npcKey,
} from "../../../game/social/npcMemory.ts";
import { metNpc, npcDesk } from "../../ui/state/npcDesk.ts";
import { nightClock, prideClock } from "../../city/events/eventClocks.ts";
import { Html } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import { isDanceMoveId, type DanceMoveId } from "../../../game/dance/moves.ts";
import { bodyOf, type Look, type Mood } from "../../../game/avatar/look.ts";
import { npcColdId } from "../../../game/health/cold.ts";
import { ColdNpc } from "../../world/ColdNpc.tsx";
import {
  loadDialogue,
  pickLine,
  type RecentLines,
} from "../../../game/dialogue/pick.ts";
import type {
  DialogueContext,
  DialogueRole,
  DialogueSituation,
} from "../../../game/dialogue/types.ts";
import { talkClipFor } from "../../../game/dance/idlePlan.ts";
import { getBuzz } from "../../effects/drunk.ts";
import { getMeters } from "../../effects/high.ts";
import { Doll } from "../../avatar/Doll.tsx";
import { useWander } from "../../world/useWander.ts";
import { CrowdFigure } from "./CrowdFigure.tsx";

/** How long a speech bubble stays up, milliseconds. */
const BUBBLE_MS = 6000;

/**
 * A standing doll that speaks from its dialogue role. It says `situation`
 * when tapped, and `greet` once when the player arrives (a situation id says
 * that one instead of the usual greeting, such as the Catwalk's theme lines).
 * `onTap` runs after the line, so a venue can hang an action on the tap.
 * `figure="crowd"` swaps the full doll for a cheap CrowdFigure, for background
 * people. `at` is [x, y, z] meters and `rot` a yaw in radians about +y; `seed`
 * varies her idle and wander; `context` (venue and so on) picks the lines and
 * keys her memory of the player as `npcKey(venue, name)`.
 */
function Npc({
  name,
  role,
  look,
  mood,
  dance,
  floor,
  hold,
  at,
  rot,
  seed,
  figure = "doll",
  situation = "tapped",
  greet = false,
  context,
  onTap,
}: {
  name: string;
  role: DialogueRole;
  look: Look;
  mood: Mood;
  /** The move a dancing NPC loops (a dance or an emote such as "bartending"). */
  dance?: DanceMoveId | undefined;
  /** The venue whose floor a dancing crowd figure follows when she has no `dance` of her own. */
  floor?: RoomId | undefined;
  /** A held pose (STILL_CLIPS id) for the pose and sit moods. */
  hold?: string | undefined;
  at: readonly [number, number, number];
  rot: number;
  seed: number;
  figure?: "doll" | "crowd" | undefined;
  situation?: DialogueSituation | undefined;
  greet?: boolean | DialogueSituation | undefined;
  context: DialogueContext;
  onTap?: (() => void) | undefined;
}) {
  const [line, setLine] = useState<string | null>(null);
  // lines she has said, which moves her on to another way of talking
  const [said, setSaid] = useState(0);
  // lines this NPC said lately, so taps rarely repeat
  const recent = useRef<RecentLines>([]);
  const timer = useRef(0);
  const mounted = useRef(true);
  const key = npcKey(context.venue, name);
  const say = (
    when: DialogueSituation,
    fallback?: readonly DialogueSituation[],
  ) => {
    // an NPC that knows the player by now calls them by name
    const { memories, player } = npcDesk.get();
    const known = nameFor(memories[key], dayOf(Date.now()), player);
    const spoken = {
      time: cityTimeOfDay(),
      ...(known ? { name: known } : {}),
      ...context,
    };
    // the line banks load lazily; a failed load is retried on the next tap
    loadDialogue().then(() => {
      if (!mounted.current) return;
      const picked = pickLine({
        role,
        situation: when,
        fallback,
        context: spoken,
        rng: Math.random,
        recent: recent.current,
      });
      recent.current = picked.recent;
      setSaid((n) => n + 1);
      setLine(picked.text);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setLine(null), BUBBLE_MS);
    }, ignore);
  };
  // greet once per mount: a room arrival, not every render (the latest
  // `say` is read through a ref, so a re-render never greets again)
  const sayNow = useRef(say);
  useEffect(() => {
    sayNow.current = say;
  });
  const greets = useRef(greet);
  // the NPC's memory key as of the mount: the greeting is a once-per-mount thing
  const mountKey = useRef(key);
  useEffect(() => {
    mounted.current = true;
    const pending = timer;
    if (greets.current) {
      const memory = npcDesk.get().memories[mountKey.current];
      sayNow.current(
        typeof greets.current === "string"
          ? greets.current
          : greetingFor(memory, dayOf(Date.now())),
      );
      metNpc(mountKey.current);
    }
    return () => {
      mounted.current = false;
      window.clearTimeout(pending.current);
    };
  }, []);
  const tap = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    // on a club night (or Pride night) here, people mostly talk about it; a
    // role with nothing to say about it falls back to its tapped lines
    const venue = context.venue;
    const program =
      venue && isRoomId(venue)
        ? stageNight(
            venue,
            nightClock(),
            readCityDateSnapshot().nowMs,
            activeTier(),
          )
        : null;
    const event = stageSituation(
      program,
      Boolean(
        venue &&
        isRoomId(venue) &&
        PRIDE_CLUBS.has(venue) &&
        prideNightOn(prideClock()),
      ),
    );
    // a player who is drunk, high, tripping, rolling or wired gets the line
    // for it first (falling back to any active event night before `tapped`);
    // the meters stay 0 at 13+ (the substances are not reachable there), so
    // only 18+ players ever hear these
    const state = stateSituation(getMeters(), getBuzz());
    // crypto.getRandomValues avoids Codacy's weak-RNG alert on Math.random().
    const roll =
      (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 0x1_0000_0000;
    const nightLine = event && roll < 0.7 ? event : null;
    if (state) say(state, nightLine ? [nightLine] : undefined);
    else say(nightLine ?? situation);
    onTap?.();
  };
  // a standing NPC gestures while her line is up (the social clip pack)
  const speaking = line !== null && mood === "idle" && figure === "doll";
  // a standing NPC steps around her station; while she talks she holds her
  // spot, still turning to the player (a held pose stays put)
  const standing = mood === "idle" && dance === undefined && hold === undefined;
  const wander = useWander(seed, STATION_RADIUS, standing, true, line !== null);
  return (
    <group position={[at[0], at[1], at[2]]} rotation-y={rot}>
      <group ref={wander.group}>
        {figure === "doll" ? (
          <Doll
            look={look}
            mood={speaking ? "dance" : mood}
            dance={speaking ? isTalkClip(talkClipFor(seed, said)) : dance}
            hold={hold}
            seed={seed}
            walk={wander.walk}
            scriptedNpcMotion
          />
        ) : (
          <CrowdFigure
            look={look}
            dance={mood === "dance"}
            move={dance}
            // only sitting is forwarded: other crowd moods stay idle as before
            mood={mood === "sit" ? "sit" : undefined}
            hold={hold}
            floor={floor}
            seed={seed}
            cold={false}
            walk={wander.walk}
          />
        )}
        <ColdNpc
          id={npcColdId(key)}
          female={bodyOf(look) !== "masculine"}
          seed={seed}
        />
        {/* a see-through tap target around the doll */}
        <mesh position={[0, 0.95, 0]} onClick={tap}>
          <cylinderGeometry args={[0.5, 0.5, 1.9, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        {line && (
          <Html position={[0, 2.25, 0]} center>
            <p className="bubble">
              <strong>{name}: </strong>
              {line}
            </p>
          </Html>
        )}
      </group>
    </group>
  );
}

/** A rejection handler that does nothing: a failed load of the line banks is
 * retried on the next tap, so it needs no error handling here. */
const ignore = () => {};

/** How far an NPC steps from her station, in meters (read at render, so its
 * place after the component is fine). */
const STATION_RADIUS = 0.35;

/** A talking clip id as the dance move the doll plays (undefined if unknown). */
function isTalkClip(id: string): DanceMoveId | undefined {
  return isDanceMoveId(id) ? id : undefined;
}

type NpcProps = Parameters<typeof Npc>[0];
/** Shop staff are off duty outside the venue's service hours. */
function ScheduledNpc({
  service,
  ...props
}: NpcProps & { service: ServiceId }) {
  const closed = useServiceStatus(service);
  return closed ? (
    <></>
  ) : (
    <Npc
      {...props}
      onTap={
        props.onTap &&
        (() => {
          if (serviceIsOpen(service)) props.onTap?.();
        })
      }
    />
  );
}
/**
 * The talking NPC. When `context.venue` is a shop or service with opening
 * hours (a `ServiceId`), she is off duty while it is closed, unless she is a
 * guard or `afterHours` is set (a night host who works after hours).
 */
export function TalkingNpc({
  afterHours,
  ...props
}: NpcProps & { afterHours?: boolean }) {
  const venue = props.context.venue;
  return isServiceId(venue) && props.role !== "guard" && !afterHours ? (
    <ScheduledNpc service={venue} {...props} />
  ) : (
    <Npc {...props} />
  );
}
