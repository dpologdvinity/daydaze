// The designated freestanding mural surface at Gallery 44. Each client sees
// only its own saved portfolio: no private artwork enters room networking.
import { useEffect, useState, type JSX } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  displayedMural,
  EMPTY_MURAL_DRAFT,
} from "../../../../game/hobbies/murals.ts";
import { MURAL_WALL } from "../../../../game/venues/outdoors/gallery.ts";
import { drawMural, MURAL_HEIGHT, MURAL_WIDTH } from "./muralCanvas.ts";
import { muralDesk } from "./muralDesk.ts";

const HEADER = 30;

/** Two meshes and one small texture, refreshed only when the saved work changes. */
export function MuralWall(): JSX.Element {
  const worldCanvas = useThree((state) => state.gl.domElement);
  const { portfolio } = muralDesk.use();
  const marks = displayedMural(portfolio) ?? EMPTY_MURAL_DRAFT.marks;
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = MURAL_WIDTH;
    canvas.height = MURAL_HEIGHT + HEADER;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#263d48";
    ctx.fillRect(0, 0, MURAL_WIDTH, HEADER);
    ctx.fillStyle = "#f8f4ee";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("GALLERY 44  ·  PRIVATE MURAL WALL", 12, 20);
    ctx.translate(0, HEADER);
    drawMural(ctx, marks);
    const next = new THREE.CanvasTexture(canvas);
    next.colorSpace = THREE.SRGBColorSpace;
    setTexture(next);
    const layers = String(marks.length);
    worldCanvas.dataset.privateMuralLayers = layers;
    return () => {
      if (worldCanvas.dataset.privateMuralLayers === layers)
        delete worldCanvas.dataset.privateMuralLayers;
      next.dispose();
    };
  }, [marks, worldCanvas]);
  const width = MURAL_WALL.width - 0.2;
  const height = (width * (MURAL_HEIGHT + HEADER)) / MURAL_WIDTH;
  return (
    <group position={[MURAL_WALL.x, 0, MURAL_WALL.z]}>
      <mesh position={[0, MURAL_WALL.height / 2, 0]}>
        <boxGeometry
          args={[MURAL_WALL.width, MURAL_WALL.height, MURAL_WALL.depth]}
        />
        <meshStandardMaterial color="#263d48" roughness={0.9} />
      </mesh>
      <mesh
        position={[0, MURAL_WALL.height / 2, -MURAL_WALL.depth / 2 - 0.01]}
        rotation-y={Math.PI}
      >
        <planeGeometry args={[width, height]} />
        {texture ? (
          <meshStandardMaterial
            key={texture.uuid}
            map={texture}
            roughness={0.9}
          />
        ) : (
          <meshStandardMaterial color="#f8f4ee" roughness={0.9} />
        )}
      </mesh>
    </group>
  );
}
