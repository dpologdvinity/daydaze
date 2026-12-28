// The community display case shows up to twelve recent collection donations.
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

export function DonationDisplay() {
  const { save } = donationDesk.use();
  const donations = save?.donations ?? [];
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
        const find = item?.kind === "city" ? findById(id.slice(5)) : undefined;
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
