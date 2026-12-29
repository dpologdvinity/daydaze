// Sitting and standing: walks the player to the nearest or tapped seat and
// plays the sit-down clip.
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { RoomId } from "../../game/rooms.ts";
import { homeSeats, seatsIn, type Seat } from "../../game/seats.ts";
import {
  getCityGroundHeightAt,
  useCitySeats,
} from "../city/cityStaticStore.ts";
import type { HomeSave } from "../../game/home/home.ts";
import type { WalkArea } from "../../game/area.ts";
import { sitInSeat, walkTo, type Player } from "./PlayerController.tsx";

/** Set by the dock's "Take a seat" button: sit on the nearest seat. */
export const seatRequest = { nearest: false };

/**
 * Tap targets on a room's chairs and stools. A tap walks the player to the
 * front of the seat; on arrival the doll sits, facing the table or bar. Any
 * new walk or key press stands her up again (see PlayerController).
 */
export function Seats({
  room,
  player,
  area,
  home,
}: {
  room: RoomId;
  player: Player;
  area: WalkArea;
  home: HomeSave;
}) {
  const citySeats = useCitySeats();
  // the apartment's seats follow wherever the sofas were placed
  const seats = useMemo(
    () =>
      room === "apartment"
        ? homeSeats(home.furniture)
        : // the city includes furniture seats (with solid-checked approaches) and walk-in venues (#669)
          room === "city"
          ? citySeats
          : seatsIn(room),
    [room, home.furniture, citySeats],
  );
  // the seat she is walking to, and whether she was seated last frame
  const pending = useRef<Seat | null>(null);
  const wasSitting = useRef(false);

  useFrame(({ gl }) => {
    if (!player.sitting) delete gl.domElement.dataset.seated;
    else if (!wasSitting.current) pending.current = null;
    wasSitting.current = player.sitting;
    if (player.seat && !player.sitting) {
      seatRequest.nearest = false;
      return;
    }
    // "Take a seat": pick the seat whose approach point is closest
    if (seatRequest.nearest) {
      seatRequest.nearest = false;
      const [px, pz] = player.walk.pos;
      const nearest = [...seats].sort(
        (a, b) =>
          Math.hypot(a.approach[0] - px, a.approach[1] - pz) -
          Math.hypot(b.approach[0] - px, b.approach[1] - pz),
      )[0];
      if (nearest) {
        // from another chair, PlayerController stands her up on the way
        pending.current = nearest;
        walkTo(player, area, nearest.approach);
      }
    }
    const seat = pending.current;
    // still on the last chair: she stands first (PlayerController), then walks
    if (!seat || player.sitting) return;
    // a different tap or a key took the player elsewhere: give up on the seat
    const t = player.walk.target;
    if (
      t &&
      (t[0] !== seat.approach[0] || t[1] !== seat.approach[1]) &&
      Math.hypot(t[0] - seat.approach[0], t[1] - seat.approach[1]) > 0.05
    ) {
      pending.current = null;
      return;
    }
    const [x, z] = player.walk.pos;
    if (Math.hypot(x - seat.approach[0], z - seat.approach[1]) > 0.25) return;
    pending.current = null;
    // she turns her back to the seat and lowers onto it as the sit-down clip
    // plays (PlayerController steps the move); she'd pop there otherwise
    sitInSeat(
      player,
      seat,
      gl,
      room === "city" ? getCityGroundHeightAt()(seat.at[0], seat.at[1]) : 0,
    );
  });

  // a tap on a seat: walk to its approach point; the frame loop above sits her on arrival
  const sit = (seat: Seat) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    // a game's seat holds her; a chair she is standing up from does not
    if (player.seat && !player.sitting && !player.seatMove) return;
    pending.current = seat;
    walkTo(player, area, seat.approach);
  };

  return (
    <>
      {seats.map((seat) => {
        // invisible 0.5 m boxes the size of the seat, as tap targets; city seats sit on the terrain
        const baseY =
          room === "city" ? getCityGroundHeightAt()(seat.at[0], seat.at[1]) : 0;
        return (
          <mesh
            key={seat.id}
            position={[seat.at[0], baseY + seat.height / 2, seat.at[1]]}
            onClick={sit(seat)}
            name={`seat-${seat.id}`}
          >
            <boxGeometry args={[0.5, seat.height, 0.5]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        );
      })}
    </>
  );
}
