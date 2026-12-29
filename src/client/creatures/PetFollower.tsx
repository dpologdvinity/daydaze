// Your pet in the world: it trots after you through the city and every room
// (pet.ts followStep keeps it beside you, never through you, sitting when you
// sit) and sleeps in the corner of your apartment until you come close. It is
// drawn with the Creature component (one skeleton clone and animation mixer).
// In the city's dog yard, once off the leash, it romps on the yard's own rules.
// The canvas carries `data-pet-dist`, `data-pet-clip` and `data-pet-free` (off the
// leash in the dog yard) for the browser tests.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import { isBlocked, type WalkArea } from "../../game/area.ts";
import {
  DOG_Y,
  inDogPark,
  newDog,
  stepDog,
  type Dog,
} from "../../game/city/park/dogPark.ts";
import {
  followStep,
  placeBeside,
  sleeping,
  type Follower,
  type PetSave,
} from "../../game/venues/outdoors/pet.ts";
import type { RoomId } from "../../game/rooms.ts";
import type { Vec2 } from "../../game/core/walk.ts";
import type { Player } from "../world/PlayerController.tsx";
import {
  playPetSound,
  resetPetSound,
  stopPetSound,
} from "../../audio/petSounds.ts";
import { parkDesk, parkWorld } from "../city/park/parkDesk.ts";
import { petCue } from "../rooms/activities/zoo/petDesk.ts";
import { Creature, type CreaturePose } from "./Creature.tsx";

/** Where the pet's bed is in the apartment (room-local x, z). */
export const PET_BED: Vec2 = [2.8, -1.6];

/** The player's pet in `room`. `pet` is the saved kind and name, `area` the
 * room's walkable area (the pet will not walk through walls), `player` the
 * local player to follow. Remounts the creature when the kind changes. */
export function PetFollower({
  pet,
  room,
  area,
  player,
}: {
  pet: PetSave;
  room: RoomId;
  area: WalkArea;
  player: Player;
}): JSX.Element {
  const canvas = useThree((s) => s.gl.domElement);
  // frame counter, so the test attributes update every 20th frame only
  const frame = useRef(0);
  // the dog yard: while off the leash the pet romps on the yard's own rules (null on the leash)
  const free = useRef<Dog | null>(null);
  // where the pet is and what it does; rewritten in place each frame
  const state = useRef<Follower>({ x: 0, z: 0, yaw: 0, clip: "idle" });
  // Track previous apartment clip so waking triggers audio once per wake.
  const prevClip = useRef<Follower["clip"]>(
    room === "apartment" ? "sleep" : "idle",
  );
  // a fresh start beside you (or in its bed) in every new room or arrival; a
  // memo rather than an effect so the pet is placed before the first frame
  useMemo(() => {
    const you = { x: player.pos.x, z: player.pos.z, yaw: player.yaw };
    state.current =
      room === "apartment"
        ? { x: PET_BED[0], z: PET_BED[1], yaw: 0, clip: "sleep" }
        : placeBeside(you);
    prevClip.current = state.current.clip;
  }, [player, room]);
  useFrame(() => {
    frame.current += 1;
    if (frame.current % 20 !== 0) return;
    const f = state.current;
    canvas.dataset.petDist = String(
      Math.round(Math.hypot(player.pos.x - f.x, player.pos.z - f.z) * 10) / 10,
    );
    canvas.dataset.petClip = f.clip;
    canvas.dataset.petFree = free.current ? "1" : "0";
  });
  // reused every frame: where you are, and the wall test
  const you = useRef({ x: 0, z: 0, yaw: 0 }).current;
  const blocked = useMemo(() => (at: Vec2) => isBlocked(area, at), [area]);
  // tell the park desk which pet this is (it also holds the leash and yard flags); clear on unmount
  useEffect(() => {
    parkDesk.set({ petName: pet.name, petKind: pet.kind });
    return () => {
      parkDesk.set({
        petName: null,
        petKind: null,
        offLeash: false,
        inYard: false,
      });
      stopPetSound();
    };
  }, [pet.name, pet.kind]);
  // changing pets (or leaving) stops playback and clears the sound cooldowns
  useEffect(() => {
    return () => resetPetSound();
  }, [pet.kind]);
  // runs every frame inside `Creature`: off the leash the dog yard drives the
  // pet; at the zoo a trick cue makes it sit or stay; in the apartment it sleeps
  // until you come close; elsewhere it follows you
  const drive = (dt: number, pose: CreaturePose) => {
    you.x = player.pos.x;
    you.z = player.pos.z;
    you.yaw = player.yaw;
    let f = state.current;
    const inYard = room === "city" && inDogPark(you.x, you.z, 0.3);
    const desk = parkDesk.get();
    if (inYard !== desk.inYard) parkDesk.set({ inYard });
    if (desk.offLeash && !inYard) parkDesk.set({ offLeash: false });
    if (inYard && desk.offLeash) {
      // written the moment it changes, not on the 20-frame tick: at the
      // 1-2 fps of a software renderer that tick can take 20 s
      if (!free.current) canvas.dataset.petFree = "1";
      const d = (free.current ??= newDog(pet.kind, f.x, f.z));
      stepDog(d, Math.min(dt, 0.1), parkWorld, Math.random);
      f.x = d.x;
      f.z = d.z;
      f.yaw = d.yaw;
      pose.x = d.x;
      pose.y = DOG_Y;
      pose.z = d.z;
      pose.yaw = d.yaw;
      pose.clip = d.clip;
      return;
    }
    if (free.current) {
      // leashed up again: beside you if you have left the yard, else where it stands
      free.current = null;
      canvas.dataset.petFree = "0";
      pose.y = 0;
      if (!inYard) {
        f = placeBeside(you);
        state.current = f;
      }
    }
    // the next state is written over the last one, in place
    const cue = petCue.get();
    const responding =
      room === "zoo" &&
      cue.until > performance.now() &&
      Math.hypot(you.x - f.x, you.z - f.z) < 3;
    if (responding && (cue.trick === "sit" || cue.trick === "stay")) {
      f.yaw = Math.atan2(you.x - f.x, you.z - f.z);
      f.clip = cue.trick === "sit" ? "sit" : "idle";
    } else if (room === "apartment") {
      const wasAsleep = prevClip.current === "sleep";
      sleeping(f, you, PET_BED, f);
      if (wasAsleep && f.clip === "sit") playPetSound(pet.kind, "wake");
    } else
      followStep(
        f,
        you,
        Math.min(dt, 0.1),
        player.sitting || player.seat?.sit === true,
        blocked,
        f,
      );
    prevClip.current = f.clip;
    pose.x = f.x;
    pose.z = f.z;
    pose.yaw = f.yaw;
    pose.clip = f.clip;
  };
  return <Creature key={pet.kind} kind={pet.kind} drive={drive} />;
}
