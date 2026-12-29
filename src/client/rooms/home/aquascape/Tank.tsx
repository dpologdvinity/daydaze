// A bounded freshwater tank with swimming fish, a glass shell and editable decor.
// The tank config (fish, hardscape, plants, lighting) is `Aquascape`
// (src/game/home/aquascape.ts), edited by `AquascapePanel.tsx` and drawn in the
// apartment by `../Apartment.tsx` for each placed "aquarium-tank" piece. All
// dimensions are meters in the piece's local frame (origin at the floor under
// its center; the tank is 1.7 m long, 0.72 m deep and 1.23 m tall with its
// lid).
import { SwimmingCreature } from "../../../creatures/Swimmer.tsx";
import { useQuality } from "../../../world/quality.ts";
import type { Aquascape } from "../../../../game/home/aquascape.ts";
import type { FishKind } from "../../../../game/venues/outdoors/creatures.ts";
import { CityHobbyProp } from "../../shared/CityHobbyProp.tsx";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";

/** Which creature model each tank fish uses. */
const KINDS: Record<Aquascape["fish"], FishKind> = {
  goldfish: "cute-goldfish",
  tetra: "cute-tetra",
  betta: "cute-betta",
};
/**
 * A tank in `config`'s look: a cabinet, sand, a back panel tinted by the
 * lighting, driftwood or two stones, optional ferns, fish swimming an ellipse
 * (1 betta, else 3 fish, 2 on the low tier) and a glass box over the water.
 * The fish stay inside the glass: the path is 0.48 m by 0.17 m about the
 * center, at heights 0.88 m and up.
 */
export function Tank({ config }: { config: Aquascape }) {
  const low = useQuality() === "low";
  const count = config.fish === "betta" ? 1 : low ? 2 : 3;
  return (
    <group>
      <mesh position={[0, 0.27, 0]}>
        <boxGeometry args={[1.7, 0.54, 0.72]} />
        <meshStandardMaterial color="#494039" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[1.66, 0.08, 0.69]} />
        <meshStandardMaterial color="#c9b99b" roughness={1} />
      </mesh>
      <mesh position={[0, 0.89, -0.34]}>
        <boxGeometry args={[1.68, 0.62, 0.025]} />
        <meshStandardMaterial
          color={config.lighting === "warm" ? "#766445" : "#235667"}
          emissive={config.lighting === "warm" ? "#a97829" : "#164f68"}
          emissiveIntensity={0.3}
        />
      </mesh>
      <mesh position={[0, 1.23, 0]}>
        <boxGeometry args={[1.7, 0.055, 0.72]} />
        <meshStandardMaterial color="#303a3b" />
      </mesh>
      {config.hardscape === "wood" ? (
        <group position={[-0.29, 0.58, -0.07]}>
          <CityHobbyProp
            model="aquarium-driftwood"
            width={0.78}
            depth={0.43}
            height={0.38}
            fallback={
              <mesh position={[0, 0.12, 0]} rotation-z={Math.PI / 2.5}>
                <cylinderGeometry args={[0.055, 0.11, 0.62, 10]} />
                <meshStandardMaterial color="#ad8056" roughness={0.9} />
              </mesh>
            }
          />
        </group>
      ) : (
        <group position={[-0.36, 0.66, -0.02]}>
          {[-0.16, 0.13].map((x, i) => (
            <mesh
              key={x}
              position={[x, 0, 0]}
              scale={[0.18, 0.14 + i * 0.035, 0.17]}
            >
              <dodecahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color="#777d77" roughness={0.95} />
            </mesh>
          ))}
        </group>
      )}
      {config.plants && (
        <AssetSlot
          fallback={
            <group position={[0.56, 0.58, -0.1]}>
              {[-0.3, 0, 0.3].map((tilt) => (
                <mesh
                  key={tilt}
                  position={[tilt * 0.15, 0.18, 0]}
                  rotation-z={tilt}
                >
                  <coneGeometry args={[0.07, 0.36, 5]} />
                  <meshStandardMaterial color="#4a8d4c" />
                </mesh>
              ))}
            </group>
          }
        >
          <group position={[0.56, 0.58, -0.1]}>
            <Prop
              dir="florist"
              model="fern-1"
              width={0.26}
              depth={0.24}
              height={0.46}
            />
          </group>
        </AssetSlot>
      )}
      <AssetSlot key={config.fish}>
        {Array.from({ length: count }, (_, i) => (
          <SwimmingCreature
            key={`${config.fish}-${i}`}
            kind={KINDS[config.fish]}
            glow={0.2}
            scale={config.fish === "goldfish" ? 0.37 : 0.55}
            // an ellipse about the tank's center, each fish a different phase
            // and height; yaw faces along the direction of travel
            path={(t, pose) => {
              const a = t * 0.7 + i * 2.1;
              pose.x = Math.cos(a) * 0.48;
              pose.y = 0.88 + i * 0.055 + Math.sin(a * 1.7) * 0.045;
              pose.z = Math.sin(a) * 0.17;
              pose.yaw = Math.atan2(-Math.sin(a) * 0.48, Math.cos(a) * 0.17);
            }}
          />
        ))}
      </AssetSlot>
      <mesh position={[0, 0.88, 0]}>
        <boxGeometry args={[1.68, 0.62, 0.7]} />
        <meshPhysicalMaterial
          color="#a7e8ef"
          transparent
          opacity={0.12}
          roughness={0.16}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
