// Draws every other player in the room copy (doll or car, name, buzz tag, chat
// bubble, tap for their card) and sends your own position and action to the
// session. Renders nothing offline. Remote positions and actions are
// interpolated by `OnlineSession.sample`, and an action string is decoded by
// `decodeAction` in `src/game/social/peerAction.ts`, which owns the format and
// the checks on what a peer may claim; this file only draws what it returns
// (and hides buzz and under-the-influence tags below the viewer's age tier).
// Also hosts two per-frame jobs that tie you to others: seating a ride
// passenger (`keepSeat`) and keeping a paired emote in place.

import { activeTier } from "../../game/core/age.ts";
import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
} from "react";
import * as THREE from "three";
import type { DanceMoveId } from "../../game/dance/moves.ts";
import { decodeSwim, type Look, type Mood } from "../../game/avatar/look.ts";
import { ROOMS, type RoomId } from "../../game/rooms.ts";
import {
  buzzTier,
  decodeAction,
  shownBuzz,
  shownUnder,
  encodeAction,
  type Doing,
  type Driven,
  type Held,
} from "../../game/social/peerAction.ts";
import { stillClipsOf } from "../../game/dance/moves.ts";
import { jumping } from "../world/jump.ts";
import { carById } from "../../game/driving/roster.ts";
import type { OnlineSession } from "../../net/client/OnlineSession.ts";
import { Doll, type WalkState } from "../avatar/Doll.tsx";
import { getBuzz } from "../effects/drunk.ts";
import { getMeters } from "../effects/high.ts";
import { strongest } from "../../game/effects/substances.ts";
import { CarMesh } from "../rooms/activities/speedway/CarMesh.tsx";
import { courierDesk } from "../city/events/courierDesk.ts";
import { driving } from "../world/driving.ts";
import { placePlayer, type Player } from "../world/PlayerController.tsx";
import {
  followSpot,
  liftOf,
  mirrored,
  together,
  type Pair,
} from "../../game/dance/together.ts";
import { faceHeight } from "../../game/dance/reach.ts";
import { DEFAULT_BODY, type BodyShape } from "../../game/avatar/body.ts";
import { pairUp, stopTogether } from "./together.ts";
import { keepSeat } from "./ride.ts";
import { seatedHold } from "../../game/dance/seatActions.ts";
import { useJetTarget } from "../rooms/water/waterpark/jetTargets.ts";
import { reactionClip } from "../../game/social/reactions.ts";
import { peerVenueAt } from "../../game/city/buildings/walkIns.ts";
import { fighting } from "../fight/state.ts";
import { coldDesk } from "../world/cold.ts";
import { reactingNow } from "../world/reaction.ts";
import { trackOrigin } from "../../game/speedway/layout.ts";

/** Everyone else sees your race kart in the Speedway's own pink (the color
 * your action string carries, since a kart has no per-player paint). */
const KART_PAINT = "#ff4fb3";
import { shownChat } from "./chatPrefs.ts";
import { playPhoneCue } from "../../audio/phoneSounds.ts";
import { onlineSession } from "./online.ts";
import { peerCard } from "./peerCard.ts";

/** How long (ms) a chat bubble stays over a head. */
const BUBBLE_MS = 6000;
/** The still-pose clip a peer lying down holds. */
const LAY_HOLD = stillClipsOf("lay")[0]?.id ?? "built";

/** The label for each shown buzz tier (the tag is that many cocktail
 * glasses). Only drawn when `shownBuzz` allows it for this player's tier. */
const BUZZ = { 1: "Tipsy", 2: "Drunk", 3: "Very drunk" } as const;

/** What the render list needs of a remote player: id, name (null until it
 * arrives) and their look (players without a look yet are not drawn). */
type Peer = { id: string; name: string | null; look: Look };
/** This player's look and body, for a peer paired with them. */
type Me = { look: Look; body: BodyShape };

/**
 * The face height a paired peer meets in a kiss (reach.ts): this player's
 * when they're with this player, else the nearest peer in the other role of
 * the same emote. Peers' dolls are drawn at the default body.
 * shortcut: worked out when this peer's action changes, so a partner whose
 * action lands later is missed until the next; track it per frame if seen.
 */
function partnerFace(
  session: OnlineSession,
  peerId: string,
  pair: Pair,
  me: Me,
): number | undefined {
  if (pairUp.get().pair?.id === peerId) return faceHeight(me.look, me.body);
  const at = session.sample(peerId);
  if (!at) return undefined;
  let best: number | undefined;
  let bestDist = 1.5;
  for (const [id, p] of session.remotePlayers) {
    if (id === peerId || !p.look) continue;
    const s = session.sample(id);
    const other = s ? decodeAction(s.action).pair : undefined;
    if (!s || other?.emote !== pair.emote || other.role === pair.role) continue;
    const dist = Math.hypot(s.x - at.x, s.z - at.z);
    if (dist < bestDist) {
      bestDist = dist;
      best = faceHeight(p.look, DEFAULT_BODY);
    }
  }
  return best;
}

/** One other player: their doll where the session says they are, walking
 * when they move, their name over their head and what they last said. */
function PeerDoll({
  session,
  peer,
  said,
  swimwear,
  waterPark,
  player,
  me,
}: {
  session: OnlineSession;
  peer: Peer;
  /** This player's look and body, for a peer kissing them. */
  me: Me;
  said: string | null;
  /** In a swimwear room they wear the swimsuit their look carries. */
  swimwear: boolean;
  waterPark: boolean;
  /** This player, whose back a piggyback rider of theirs sits on. */
  player: Player;
}) {
  const group = useRef<THREE.Group>(null);
  const walk = useMemo<{ current: WalkState }>(
    () => ({ current: { speed: 0 } }),
    [],
  );
  const last = useRef<{ x: number; z: number } | null>(null);
  const [doing, setDoing] = useState<Doing>({
    mood: "idle",
  });
  useJetTarget(
    group,
    waterPark && !doing.car && !doing.ride,
    0.15,
    doing.seat?.pose === "sit" ? 1.4 : 1.8,
  );
  // the last action string and what it decodes to: decode only on change
  const heard = useRef<{ action: string; next: Doing }>({
    action: "idle",
    next: { mood: "idle" },
  });
  useFrame((_, dt) => {
    const g = group.current;
    const at = session.sample(peer.id);
    if (!g || !at) return;
    const was = heard.current;
    if (at.action !== was.action)
      heard.current = { action: at.action, next: decodeAction(at.action) };
    const { next } = heard.current;
    // a peer's jump: the count steps once as they take off
    if (next.jump && !was.next.jump)
      walk.current.jump = (walk.current.jump ?? 0) + 1;
    // a peer's flinch, trip, or sneeze: each new reaction plays its clip once
    if (next.react && next.react !== was.next.react) {
      walk.current.react = {
        id: reactionClip(next.react),
        n: (walk.current.react?.n ?? 0) + 1,
      };
      if (next.react === "sneeze") {
        coldDesk.onExpose?.({
          fromPos: [at.x, at.z],
          fromYaw: at.yaw,
          sneezerMasked: false,
        });
      }
    }
    // height comes only with each move: ease it, so rides don't step
    // a piggyback rider sits up on the lead's back
    const y =
      (next.seat?.y ?? 0) +
      (next.pair?.role === "follow" ? liftOf(next.pair.emote) : 0);
    g.visible = true;
    g.position.set(
      at.x,
      Math.abs(y - g.position.y) > 3
        ? y
        : g.position.y + (y - g.position.y) * Math.min(1, dt * 10),
      at.z,
    );
    g.rotation.y = at.yaw;
    // riding piggyback on this player: drawn on their back as they are now,
    // not where the rider's (later-arriving) moves say
    const mine = pairUp.get().pair;
    if (
      mine?.id === peer.id &&
      mine.role === "lead" &&
      next.pair?.role === "follow" &&
      together(next.pair.emote).behind
    ) {
      const yaw = player.walk.yaw;
      const gap = together(next.pair.emote).gap;
      g.position.x = player.pos.x - gap * Math.sin(yaw);
      g.position.z = player.pos.z - gap * Math.cos(yaw);
      g.rotation.y = yaw;
    }
    const prev = last.current;
    const moved = prev ? Math.hypot(at.x - prev.x, at.z - prev.z) : 0;
    // easing onto or off a chair is not walking: the sit and stand-up clips play
    const eased = next.seat?.pose === "sit" || next.seat?.pose === "rise";
    walk.current.speed = dt > 0 && !eased ? Math.min(4, moved / dt) : 0;
    walk.current.yaw = at.yaw;
    if (prev) {
      prev.x = at.x;
      prev.z = at.z;
    } else last.current = { x: at.x, z: at.z };
    // a new height alone (a ride climbing) needs no re-render
    if (
      next !== was.next &&
      (next.mood !== doing.mood ||
        next.dance !== doing.dance ||
        next.seat?.pose !== doing.seat?.pose ||
        next.seat?.hold !== doing.seat?.hold ||
        next.car?.id !== doing.car?.id ||
        next.car?.color !== doing.car?.color ||
        next.car?.courier !== doing.car?.courier ||
        next.car?.mods?.rims !== doing.car?.mods?.rims ||
        next.car?.mods?.glow !== doing.car?.mods?.glow ||
        next.car?.mods?.tint !== doing.car?.mods?.tint ||
        next.car?.mods?.wrap !== doing.car?.mods?.wrap ||
        next.buzz !== doing.buzz ||
        next.under !== doing.under ||
        next.pair?.emote !== doing.pair?.emote ||
        next.pair?.role !== doing.pair?.role ||
        next.ride !== doing.ride)
    )
      setDoing(next);
  });
  const car = doing.car ? carById(doing.car.id) : null;
  const buzz = shownBuzz(doing.buzz, activeTier());
  const under = shownUnder(doing.under, activeTier());
  const peerNext = session.remotePlayers.get(peer.id)?.next;
  const sessionRoom = session.room()?.roomId;
  return (
    <group
      ref={group}
      visible={false}
      onClick={(e) => {
        if (e.delta > 6) return;
        e.stopPropagation();
        peerCard.set({ open: { id: peer.id, name: peer.name ?? "Guest" } });
      }}
    >
      {car ? (
        <CarMesh
          key={`${car.id}${doing.car?.color}${doing.car?.mods?.wrap}`}
          spec={car}
          color={doing.car?.color ?? "#ffffff"}
          mods={doing.car?.mods}
          // CarMesh starts hidden for the speedway's own placement
          ref={(g: THREE.Group | null) => {
            if (g) g.visible = true;
          }}
        />
      ) : doing.ride ? null : (
        <Doll
          look={peer.look}
          swim={swimwear ? decodeSwim(peer.look.swim) : null}
          mood={doing.mood}
          hold={doing.seat?.pose === "lie" ? LAY_HOLD : doing.seat?.hold}
          dance={doing.dance}
          boxing={Boolean(
            peerNext &&
            sessionRoom &&
            peerVenueAt(sessionRoom, peerNext) === "boxing-gym" &&
            (doing.dance === "fight-stance" ||
              doing.react?.startsWith("fight-")),
          )}
          couple={
            doing.pair && mirrored(doing.pair.emote)
              ? doing.pair.role
              : undefined
          }
          partnerFace={
            doing.pair
              ? partnerFace(session, peer.id, doing.pair, me)
              : undefined
          }
          under={under}
          walk={walk}
          seed={peer.id.length * 7}
        />
      )}
      <Html position={[0, car ? 2.3 : 2.05, 0]} center zIndexRange={[20, 10]}>
        <div
          className="peer-tag"
          data-doing={
            car
              ? `car:${car.id}`
              : doing.ride
                ? "ride"
                : doing.pair
                  ? `pair:${doing.pair.emote}`
                  : (doing.seat?.pose ?? doing.mood)
          }
        >
          {said && <p className="bubble npc-bubble">{said}</p>}
          {doing.car?.courier && <span className="peer-courier">Courier</span>}
          {/* a 13+ client never shows a buzz tag, whatever a peer sends */}
          {buzz && (
            <span className="peer-buzz" role="img" aria-label={BUZZ[buzz]}>
              {"🍸".repeat(buzz)}
            </span>
          )}
          <button
            type="button"
            className="nametag"
            aria-label={`${peer.name ?? "Guest"}: open their card`}
            onClick={() =>
              peerCard.set({
                open: { id: peer.id, name: peer.name ?? "Guest" },
              })
            }
          >
            {peer.name ?? "Guest"}
          </button>
        </div>
      </Html>
    </group>
  );
}

/**
 * Everyone else in this room copy, and our own moves out to them. Renders
 * nothing when playing offline. `room` is the current room (a change forces
 * a fresh position send); `player`, `mood`, `dance` and `sitHold` describe
 * this player for the action string; `look` and `body` are the viewer's own,
 * used when a peer pairs with them.
 */
export function OnlinePeers({
  room,
  player,
  mood,
  dance,
  sitHold,
  look,
  body,
}: {
  room: RoomId;
  player: Player;
  /** This player's look and body sliders, for a peer kissing them. */
  look: Look;
  body: BodyShape;
  mood: Mood;
  dance: DanceMoveId;
  /** The sit pose this player picked ("built" for none). */
  sitHold: string;
}): JSX.Element | null {
  const session = onlineSession();
  const me = useMemo(() => ({ look, body }), [look, body]);
  const [peers, setPeers] = useState<Peer[]>([]);
  // Publish the actual position after a join, even for a stationary player.
  // What was last sent (x, z, yaw, action, room), to skip an unchanged frame;
  // NaN x forces a resend after a join or a new snapshot.
  const sent = useRef({ x: NaN, z: NaN, yaw: NaN, action: "", room });
  // chat bubbles by player id, each with the time it appeared
  const [said, setSaid] = useState<
    Record<string, { text: string; at: number }>
  >({});
  useEffect(() => {
    if (!session) return;
    const refresh = () =>
      setPeers(
        [...session.remotePlayers.values()].flatMap((p) =>
          p.look ? [{ id: p.id, name: p.name, look: p.look }] : [],
        ),
      );
    const offs = [
      session.on("profile", () => {
        // A hibernated room restores a player's profile before their position.
        // Republish the last local pose when another player joins, even if the
        // render loop is paused, then sample a fresh pose on the next frame.
        const last = sent.current;
        if (
          last.room === room &&
          session.room()?.roomId === room &&
          Number.isFinite(last.x)
        )
          session.sendMove(last.x, last.z, last.yaw, last.action);
        sent.current.x = NaN;
        refresh();
      }),
      session.on("leave", refresh),
      session.on("snapshot", () => {
        sent.current.x = NaN;
        refresh();
      }),
      session.on("chat", ({ id, text }) => {
        // a muted player's chat never shows
        if (peerCard.get().mutes.includes(id)) return;
        playPhoneCue("message-received", { dedupKey: `${id}:${text}` });
        setSaid((s) => ({
          ...s,
          [id]: { text: shownChat(text), at: Date.now() },
        }));
      }),
    ];
    refresh();
    return () => offs.forEach((off) => off());
  }, [session, room]);
  // bubbles fade on their own
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setSaid((s) => {
        const keep = Object.entries(s).filter(
          ([, v]) => now - v.at < BUBBLE_MS,
        );
        return keep.length === Object.keys(s).length
          ? s
          : Object.fromEntries(keep);
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  // where an emote with someone began: walking off from it ends the emote
  const anchor = useRef({ x: 0, z: 0, set: false });
  // Reusable scratch objects so useFrame avoids allocating when inputs are unchanged.
  const scratch = useRef<{
    seat: Held;
    car: Driven;
    pair: { emote: Pair["emote"]; role: Pair["role"] };
    leadAt: [number, number];
    holdInput: {
      mood: Mood;
      dance: DanceMoveId;
      picked: string;
      seatHold: string | undefined;
    };
    hasAction: boolean;
    mood: Mood;
    dance: DanceMoveId;
    hasSeat: boolean;
    hasCar: boolean;
    carId: string;
    carColor: string;
    carMods: Driven["mods"];
    courier: boolean;
    buzz: number;
    hasPair: boolean;
    passenger: boolean;
    jump: boolean;
    react: ReturnType<typeof reactingNow>;
    under: ReturnType<typeof shownUnder>;
  }>({
    seat: { pose: "stand", y: 0, hold: undefined },
    car: { id: "", color: "", mods: undefined },
    pair: { emote: "hug", role: "lead" },
    leadAt: [0, 0],
    // "groove" is a placeholder: hasAction is false until the first save.
    holdInput: {
      mood: "idle",
      dance: "groove",
      picked: "",
      seatHold: undefined,
    },
    hasAction: false,
    mood: "idle",
    dance: "groove",
    hasSeat: false,
    hasCar: false,
    carId: "",
    carColor: "",
    carMods: undefined,
    courier: false,
    buzz: 0,
    hasPair: false,
    passenger: false,
    jump: false,
    react: null,
    under: undefined,
  });
  const canvas = useThree((st) => st.gl.domElement);
  useFrame(() => {
    // a passenger sits where the driver's car is (ride.ts)
    keepSeat(player);
    const s = sent.current;
    const sc = scratch.current;
    const { pair } = pairUp.get();
    if (!pair) anchor.current.set = false;
    else if (!pair.placed) {
      // the follow steps into place by the lead, facing them
      const lead = session?.sample(pair.id);
      if (lead) {
        sc.leadAt[0] = lead.x;
        sc.leadAt[1] = lead.z;
        const spot = followSpot(pair.e, sc.leadAt, lead.yaw);
        placePlayer(player, spot.at[0], spot.at[1]);
        player.walk.target = null;
        player.yaw = player.walk.yaw = player.before.yaw = spot.yaw;
        pairUp.set({ pair: { ...pair, placed: true } });
      }
    } else if (together(pair.e).behind) {
      // a piggyback moves as one: the rider stays on the lead's back
      // wherever they walk (the rider's own walking is off), and walking
      // away never ends it; Stop does
      const lead = pair.role === "follow" && session?.sample(pair.id);
      if (lead) {
        sc.leadAt[0] = lead.x;
        sc.leadAt[1] = lead.z;
        const spot = followSpot(pair.e, sc.leadAt, lead.yaw);
        placePlayer(player, spot.at[0], spot.at[1]);
        player.yaw = player.walk.yaw = player.before.yaw = spot.yaw;
      }
    } else if (!anchor.current.set) {
      anchor.current.x = player.pos.x;
      anchor.current.z = player.pos.z;
      anchor.current.set = true;
    } else if (
      Math.hypot(
        player.pos.x - anchor.current.x,
        player.pos.z - anchor.current.z,
      ) > 0.4
    )
      stopTogether();
    if (!session) return;
    // seated or riding, they're drawn on the seat, not where they walked
    // up; driving, as their car
    const city = driving.session?.kind === "city" ? driving.session : null;
    // racing at the Speedway: the kart, where its track sits in the room
    const racing = driving.session?.kind === "race" ? driving.session : null;
    const kart = racing?.race.cars[0];
    const track = racing && trackOrigin(racing.track.id);
    // The local bumper session has no peer vehicle to carry its seat.
    const seat = driving.session?.kind === "bumpers" ? null : player.seat;
    const at = seat?.position ?? player.pos;
    const x = city
      ? city.car.position[0]
      : kart && track
        ? track[0] + kart.state.position[0]
        : at.x;
    const z = city
      ? city.car.position[1]
      : kart && track
        ? track[1] + kart.state.position[1]
        : at.z;
    const yaw = city?.car.yaw ?? kart?.state.yaw ?? seat?.yaw ?? player.yaw;
    const inFight = fighting.get().active;
    const effectiveMood: Mood = inFight ? "dance" : mood;
    const effectiveDance: DanceMoveId = inFight ? "fight-stance" : dance;
    const hasSeat = seat !== null;
    const seatPose: Held["pose"] = seat
      ? seat.lie
        ? "lie"
        : player.sitting || seat.sit
          ? "sit"
          : player.seatMove?.seat === seat
            ? "rise"
            : "stand"
      : "stand";
    const seatY = seat ? seat.position.y : 0;
    // what her hands do on a chair: the same pick her own doll makes
    let seatHold: string | undefined;
    if (seat && player.sitting && !seat.lie && !seat.sit) {
      sc.holdInput.mood = mood;
      sc.holdInput.dance = dance;
      sc.holdInput.picked = sitHold;
      sc.holdInput.seatHold = seat.hold;
      const hold = seatedHold(sc.holdInput);
      seatHold = hold === "built" ? undefined : hold;
    }
    const hasCar = Boolean(city || (kart && track));
    const carId = city ? city.spec.id : kart && track ? kart.spec.id : "";
    const carColor = city ? city.color : kart && track ? KART_PAINT : "";
    const carMods = city ? city.mods : undefined;
    const courier = city ? courierDesk.get().run !== null : false;
    const buzz = buzzTier(getBuzz());
    const hasPair = Boolean(pair?.placed);
    const pairEmote = pair?.placed ? pair.e : sc.pair.emote;
    const pairRole = pair?.placed ? pair.role : sc.pair.role;
    const passenger = driving.passenger !== null;
    const jump = jumping(performance.now());
    const react = reactingNow();
    const under = shownUnder(strongest(getMeters()) ?? undefined, activeTier());

    const actionChanged =
      !sc.hasAction ||
      sc.mood !== effectiveMood ||
      sc.dance !== effectiveDance ||
      sc.hasSeat !== hasSeat ||
      (hasSeat &&
        (sc.seat.pose !== seatPose ||
          sc.seat.y !== seatY ||
          sc.seat.hold !== seatHold)) ||
      sc.hasCar !== hasCar ||
      (hasCar &&
        (sc.carId !== carId ||
          sc.carColor !== carColor ||
          sc.carMods !== carMods ||
          sc.courier !== courier)) ||
      sc.buzz !== buzz ||
      sc.hasPair !== hasPair ||
      (hasPair && (sc.pair.emote !== pairEmote || sc.pair.role !== pairRole)) ||
      sc.passenger !== passenger ||
      sc.jump !== jump ||
      sc.react !== react ||
      sc.under !== under;

    // Treat NaN in sent.current (used to force resend on profile/snapshot) as moved.
    const moved =
      !(Math.abs(x - s.x) < 0.01) ||
      !(Math.abs(z - s.z) < 0.01) ||
      !(Math.abs(yaw - s.yaw) < 0.01) ||
      room !== s.room;

    if (!moved && !actionChanged) return;

    const saveActionCache = () => {
      sc.hasAction = true;
      sc.mood = effectiveMood;
      sc.dance = effectiveDance;
      sc.hasSeat = hasSeat;
      sc.hasCar = hasCar;
      sc.carId = carId;
      sc.carColor = carColor;
      sc.carMods = carMods;
      sc.courier = courier;
      sc.buzz = buzz;
      sc.hasPair = hasPair;
      sc.passenger = passenger;
      sc.jump = jump;
      sc.react = react;
      sc.under = under;
    };

    let action = s.action;
    if (actionChanged) {
      if (hasSeat) {
        sc.seat.pose = seatPose;
        sc.seat.y = seatY;
        sc.seat.hold = seatHold;
      }
      if (hasCar) {
        sc.car.id = carId;
        sc.car.color = carColor;
        sc.car.mods = carMods;
        if (courier) sc.car.courier = true;
        else delete sc.car.courier;
      }
      if (hasPair) {
        sc.pair.emote = pairEmote;
        sc.pair.role = pairRole;
      }
      action = encodeAction(
        effectiveMood,
        effectiveDance,
        hasSeat ? sc.seat : undefined,
        hasCar ? sc.car : undefined,
        buzz,
        hasPair ? sc.pair : undefined,
        passenger,
        jump,
        react ?? undefined,
        under,
      );
    }
    if (!moved && action === s.action) {
      saveActionCache();
      return;
    }
    if (session.sendMove(x, z, yaw, action)) {
      s.x = x;
      s.z = z;
      s.yaw = yaw;
      s.action = action;
      s.room = room;
      saveActionCache();
      // where this player is, for the browser tests (a passenger moves
      // without walking)
      canvas.dataset.spot = `${x.toFixed(1)},${z.toFixed(1)}`;
    } else {
      // sendMove failed: force re-check on the next frame so it retries.
      sc.hasAction = false;
    }
  });
  if (!session) return null;
  return (
    <Suspense fallback={null}>
      {peers.map((p) => (
        <PeerDoll
          key={p.id}
          session={session}
          peer={p}
          said={said[p.id]?.text ?? null}
          swimwear={ROOMS[room].swimwear === true}
          waterPark={room === "water-park"}
          player={player}
          me={me}
        />
      ))}
    </Suspense>
  );
}
