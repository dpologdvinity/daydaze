// The community display case shows up to twelve recent collection donations.
import { findById } from "../../../game/city/finds.ts";
import { DONATION_CASE } from "../../../game/museum.ts";
import { MUSEUM_ITEMS, museumItem } from "../../../game/museumDonations.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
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
        const round =
          find?.set === "pins" ||
          find?.set === "buttons" ||
          find?.set === "tokens";
        const stone = find?.set === "fossils" || find?.set === "charms";
        return (
          <mesh
            key={id}
            position={[
              -0.85 + (index % 6) * 0.34,
              0.91,
              -0.19 + Math.floor(index / 6) * 0.36,
            ]}
          >
            {round ? (
              <cylinderGeometry args={[0.09, 0.09, 0.035, 24]} />
            ) : stone ? (
              <dodecahedronGeometry args={[0.11, 1]} />
            ) : (
              <boxGeometry args={[0.22, 0.04, 0.15]} />
            )}
            <meshStandardMaterial
              color={round ? "#b78d45" : stone ? "#ad8db1" : "#dfd4ac"}
              roughness={0.48}
              metalness={round ? 0.5 : 0.05}
            />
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
