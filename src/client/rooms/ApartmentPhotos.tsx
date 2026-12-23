// An apartment wall of the owner's local instant prints, composed into one
// texture so even a full album takes only a single picture draw call.
import { Html } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { loadSnaps, snaps } from "../albumSnaps.ts";
import { collectionsBook } from "../ui/Collections.tsx";
import { canvasTex } from "./shared/materials.ts";

const WIDTH = 2048;
const HEIGHT = 1536;
const CELL = 512;

export function ApartmentPhotos() {
  const { list } = snaps.use();
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const texture = useMemo(
    () =>
      canvasTex(WIDTH, HEIGHT, (ctx) => {
        ctx.fillStyle = "#523142";
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }),
    [],
  );
  useEffect(() => {
    loadSnaps();
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => {
    const canvas: unknown = texture.image;
    if (!(canvas instanceof HTMLCanvasElement)) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let active = true;
    ctx.fillStyle = "#523142";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    list.slice(0, 12).forEach((snap, i) => {
      const image = new Image();
      image.onload = () => {
        if (!active) return;
        const width = Math.min(
          CELL - 36,
          ((CELL - 36) * image.width) / image.height,
        );
        const height = (width * image.height) / image.width;
        const x = (i % 4) * CELL + (CELL - width) / 2;
        const y = Math.floor(i / 4) * CELL + (CELL - height) / 2;
        ctx.drawImage(image, x, y, width, height);
        texture.needsUpdate = true;
        invalidate();
      };
      image.src = snap.src;
    });
    texture.needsUpdate = true;
    invalidate();
    gl.domElement.dataset.apartmentPhotos = String(list.length);
    return () => {
      active = false;
      delete gl.domElement.dataset.apartmentPhotos;
    };
  }, [texture, list, invalidate, gl]);
  return (
    <group
      name="apartment-photo-gallery"
      position={[-3.92, 1.95, 0]}
      rotation-y={Math.PI / 2}
    >
      <mesh>
        <boxGeometry args={[2.15, 1.64, 0.035]} />
        <meshStandardMaterial
          color="#b88955"
          metalness={0.35}
          roughness={0.6}
        />
      </mesh>
      <mesh position-z={0.022}>
        <planeGeometry args={[2.05, 1.54]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <Html position={[0, -0.9, 0.1]} center zIndexRange={[10, 0]}>
        <button
          type="button"
          className="ride-sign"
          onClick={() => collectionsBook.set({ open: true, tab: "Album" })}
        >
          Photo album
        </button>
      </Html>
    </group>
  );
}
