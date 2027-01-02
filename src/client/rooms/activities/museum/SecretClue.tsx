// A small physical clue stand in each secret-chain venue, streamed with that
// venue. The last stop's amber lantern replaces the paper/token above the stand.
import {
  nextSecretStop,
  SECRET_CHAIN_IDS,
  SECRET_CHAINS,
} from "../../../../game/hobbies/secretChains.ts";
import type { RoomId } from "../../../../game/rooms.ts";
import type { PickHandler } from "../../shared/Floor.tsx";
import { secretDesk } from "./secretJournal.ts";

/** Only the next clue is visible. Clicking the stand walks to its floor
 * position; the accessible journal's inspect button then collects it. */
export function SecretClue({
  venue,
  onPick,
}: {
  venue: RoomId;
  onPick: PickHandler;
}) {
  const { journal } = secretDesk.use();
  return SECRET_CHAIN_IDS.map((id) => {
    const stop = nextSecretStop(journal, id);
    if (!stop || stop.venue !== venue) return null;
    const last = stop === SECRET_CHAINS[id].stops.at(-1);
    return (
      <group
        key={id}
        position={[stop.at[0], 0, stop.at[1]]}
        onClick={(event) => {
          if (event.delta > 6) return;
          event.stopPropagation();
          onPick([event.point.x, event.point.z]);
        }}
        name={`secret-clue-${id}`}
      >
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.14, 0.19, 0.9, 8]} />
          <meshStandardMaterial color="#744722" roughness={0.75} />
        </mesh>
        <mesh position={[0, 0.91, 0]}>
          <boxGeometry args={[0.64, 0.08, 0.42]} />
          <meshStandardMaterial color="#dca756" roughness={0.45} />
        </mesh>
        {last ? (
          <>
            <mesh position={[0, 1.17, 0]}>
              <cylinderGeometry args={[0.19, 0.23, 0.43, 6]} />
              <meshStandardMaterial
                color="#ffc25c"
                emissive="#d88724"
                emissiveIntensity={0.7}
                roughness={0.5}
              />
            </mesh>
            <mesh position={[0, 1.41, 0]}>
              <coneGeometry args={[0.28, 0.2, 6]} />
              <meshStandardMaterial color="#9b641f" roughness={0.45} />
            </mesh>
          </>
        ) : (
          <mesh position={[0, 1.02, 0]} rotation={[-0.2, 0, 0.15]}>
            <boxGeometry args={[0.37, 0.12, 0.28]} />
            <meshStandardMaterial
              color="#ffe3a7"
              emissive="#ad8045"
              emissiveIntensity={0.35}
              roughness={0.8}
            />
          </mesh>
        )}
      </group>
    );
  });
}
