// An apartment wall of the owner's local instant prints, composed into one
// texture so even a full album takes only a single picture draw call. Hung on
// the west wall; mounted by `Apartment.tsx` for the owner only (a visitor does
// not see the owner's album).
import { Html } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { framedSnaps, loadSnaps, snaps } from "../../albumSnaps.ts";
import { collectionsBook } from "../../ui/state/collectionsBook.ts";
import { CityHobbyProp } from "../shared/CityHobbyProp.tsx";
import { canvasTex } from "../shared/materials.ts";

/**
 * Size in pixels of the one canvas all prints are composed on (4:3, like the
 * 1.28 by 0.96 m picture it is shown on); MAT is the gap in pixels left around
 * each print inside its grid cell (the wall color shows through; no border is
 * drawn).
 */
const WIDTH = 2048;
const HEIGHT = 1536;
const MAT = 36;

/**
 * The framed wall of prints from the album (`framedSnaps`), laid out in a
 * square-ish grid, with a "View photos" button that opens the album and an
 * instant camera on a ledge. The canvas repaints when the album changes; each
 * print loads asynchronously. Publishes the print count on the canvas's
 * `data-apartment-photos` for tests.
 */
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
    const prints = framedSnaps(list);
    const columns = Math.max(1, Math.ceil(Math.sqrt(prints.length)));
    const rows = Math.max(1, Math.ceil(prints.length / columns));
    const cellWidth = WIDTH / columns;
    const cellHeight = HEIGHT / rows;
    prints.forEach((snap, i) => {
      const image = new Image();
      image.onload = () => {
        if (!active) return;
        const width = Math.min(
          cellWidth - MAT,
          ((cellHeight - MAT) * image.width) / image.height,
        );
        const height = (width * image.height) / image.width;
        const x = (i % columns) * cellWidth + (cellWidth - width) / 2;
        const y =
          Math.floor(i / columns) * cellHeight + (cellHeight - height) / 2;
        ctx.drawImage(image, x, y, width, height);
        texture.needsUpdate = true;
        invalidate();
      };
      image.src = snap.src;
    });
    texture.needsUpdate = true;
    invalidate();
    gl.domElement.dataset.apartmentPhotos = String(prints.length);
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
        <boxGeometry args={[1.36, 1.04, 0.035]} />
        <meshStandardMaterial
          color="#b88955"
          metalness={0.35}
          roughness={0.6}
        />
      </mesh>
      <mesh position-z={0.022}>
        <planeGeometry args={[1.28, 0.96]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <group position={[0.5, -0.67, 0.11]}>
        <mesh position={[0, -0.018, 0]}>
          <boxGeometry args={[0.28, 0.036, 0.18]} />
          <meshStandardMaterial color="#604436" roughness={0.68} />
        </mesh>
        <CityHobbyProp
          model="instant-camera"
          width={0.19}
          depth={0.13}
          height={0.13}
          fallback={
            <group>
              <mesh position={[0, 0.06, 0]}>
                <boxGeometry args={[0.19, 0.12, 0.09]} />
                <meshStandardMaterial color="#e9d7c4" />
              </mesh>
              <mesh position={[0, 0.065, 0.055]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.036, 0.036, 0.025, 14]} />
                <meshStandardMaterial color="#30373b" />
              </mesh>
            </group>
          }
        />
      </group>
      <Html position={[0, -0.58, 0.1]} center zIndexRange={[3, 0]}>
        <button
          type="button"
          className="ride-sign"
          onClick={() => collectionsBook.set({ open: true, tab: "Album" })}
        >
          View photos
        </button>
      </Html>
    </group>
  );
}
