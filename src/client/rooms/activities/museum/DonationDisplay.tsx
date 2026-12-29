// The museum's community display case: a glass-topped counter at
// `DONATION_CASE` that shows the twelve most recent donations in the player's
// save. Scene piece of `../Museum.tsx`; it re-renders when the App-owned
// `donationDesk` store changes, and draws nothing but the empty case before a
// save is bound.
import { findById } from "../../../../game/city/events/finds.ts";
import { DONATION_CASE } from "../../../../game/venues/outdoors/museum.ts";
import {
  MUSEUM_ITEMS,
  museumItem,
} from "../../../../game/hobbies/museumDonations.ts";
import { HobbyProp } from "../../shared/HobbyProp.tsx";
import { FIND_MODELS } from "../../shared/hobbyModels.ts";
import { MARQUEE, NeonText } from "../../shared/Neon.tsx";
import { donationDesk } from "./donationDesk.ts";

/** The display case. Local coordinates: the group origin is the floor point
 * under the case's center; the case is 2.2 m wide (x), 0.7 m deep (z). */
export function DonationDisplay() {
  const { save } = donationDesk.use();
  const donations = save?.donations ?? [];
  // Newest twelve: two rows of six on the counter top, oldest drop off.
  const visible = donations.slice(-12);
  return (
    <group position={[DONATION_CASE[0], 0, DONATION_CASE[1]]}>
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[2.2, 0.8, 0.7]} />
        <meshStandardMaterial color="#603f2b" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.82, 0]}>
        <boxGeometry args={[2.2, 0.06, 0.7]} />
        <meshStandardMaterial color="#d9bb8b" roughness={0.82} />
      </mesh>
      <mesh position={[0, 1.11, 0]}>
        <boxGeometry args={[2.2, 0.52, 0.7]} />
        <meshStandardMaterial
          color="#c9e7e3"
          transparent
          opacity={0.13}
          depthWrite={false}
          roughness={0.12}
        />
      </mesh>
      {visible.map((id, index) => {
        const item = museumItem(id);
        // City finds ("city:<findId>") get their real model; fish and harvest
        // certificates have no model and show as a flat card. The slice drops
        // the five-character "city:" prefix.
        const find = item?.kind === "city" ? findById(id.slice(5)) : undefined;
        // Six per row, 0.34 m apart, two rows 0.36 m apart, on the counter top
        // (y 0.85, just above the 0.82 m slab).
        const position: [number, number, number] = [
          -0.85 + (index % 6) * 0.34,
          0.85,
          -0.19 + Math.floor(index / 6) * 0.36,
        ];
        return find ? (
          <HobbyProp
            key={id}
            model={FIND_MODELS[find.name]}
            position={position}
            size={0.23}
          />
        ) : (
          <mesh key={id} position={position}>
            <boxGeometry args={[0.22, 0.014, 0.15]} />
            <meshStandardMaterial color="#dfd4ac" roughness={0.48} />
          </mesh>
        );
      })}
      {/* The sign is yawed half a turn so it reads from the far side of the
          case, with the count of donated items out of all donatable ones. */}
      <NeonText
        text={`COMMUNITY COLLECTION ${donations.length}/${MUSEUM_ITEMS.length}`}
        font={MARQUEE}
        color="#f4d7a5"
        width={2.2}
        position={[0, 1.62, -0.36]}
        rotation={[0, Math.PI, 0]}
      />
    </group>
  );
}
