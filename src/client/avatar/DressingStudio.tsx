// A private preview scene in the existing WebGL canvas. The world stays mounted
// so closing the dressing room returns to the player's exact location. It takes
// over rendering (see the priority-2 `useFrame`): the studio scene is drawn
// into the part of the canvas not covered by the dressing drawer, with its own
// camera, lights and orbit controls. Shown by the wardrobe UI (`../ui/wardrobe/`).
import { OrbitControls } from "@react-three/drei";
import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { bodyScales, type BodyShape } from "../../game/avatar/body.ts";
import { faceHeightOf } from "../../game/core/cameraZoom.ts";
import { bodyOf, type Look, type SwimLook } from "../../game/avatar/look.ts";
import type { View } from "../world/CameraRig.tsx";
import { HumanDoll } from "./human/HumanDoll.tsx";
import { useKeyPan } from "./useKeyPan.ts";

/** How far (meters) the view may pan from where the doll was framed. */
const PAN_LIMIT = 1.5;

/** Sets the canvas's `data-studio="ready"` after 10 frames of the doll being
 * mounted (inside Suspense, so only once the model has loaded), for the tests
 * and screenshots to wait on. */
function PreviewReady() {
  const gl = useThree((s) => s.gl);
  const frames = useRef(0);
  useFrame(() => {
    if (++frames.current >= 10 && gl.domElement.dataset.studio !== "ready")
      gl.domElement.dataset.studio = "ready";
  });
  return null;
}

/** The dressing-room preview. `look`, `body` and `swim` are what the doll
 * wears and her shape and swim gear; `view` picks the framing ("face" and
 * "detail" close up, anything else full length). The camera and controls
 * target reset when the framing or body height changes. */
export function DressingStudio({
  look,
  body,
  swim,
  view,
  frozen,
}: {
  look: Look;
  body: BodyShape;
  swim: SwimLook | null;
  view: View;
  /** Holds the doll's pose still (the drawer's "Freeze pose" button). */
  frozen: boolean;
}) {
  const scene = useMemo(() => new THREE.Scene(), []);
  const camera = useMemo(
    () => new THREE.PerspectiveCamera(30, 1, 0.05, 30),
    [],
  );
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const setEvents = useThree((s) => s.setEvents);
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  // The exposed canvas area in CSS pixels, measured from the drawer: its size
  // and its distance `bottom` from the canvas's bottom edge (the GL viewport's origin).
  const stage = useRef({ width: 1, height: 1, bottom: 0 });
  const controls = useRef<OrbitControlsImpl>(null);
  // close-up framings aim at the face; full-length ones at about chest height
  const close = view === "face" || view === "detail";
  const height = bodyScales(body).height;
  const targetY = close
    ? faceHeightOf(bodyOf(look), false) * height
    : 0.88 * height;
  const target = useMemo<[number, number, number]>(
    () => [0, targetY, 0],
    [targetY],
  );

  useEffect(() => {
    camera.position.set(0, targetY, close ? 1.15 : 4.2 * height);
    camera.lookAt(0, targetY, 0);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, close, height, targetY, invalidate]);

  // the framed point the pan limit is measured from
  const home = useMemo(() => new THREE.Vector3(...target), [target]);

  useKeyPan(controls, camera, home, PAN_LIMIT);

  // While the studio is up the world's pointer events are off (the canvas
  // belongs to the studio's orbit controls); restore everything on close.
  useEffect(() => {
    const enabled = get().events.enabled;
    setEvents({ enabled: false });
    gl.domElement.dataset.studio = "loading";
    return () => {
      setEvents({ enabled });
      delete gl.domElement.dataset.studio;
      const current = get().size;
      gl.setViewport(0, 0, current.width, current.height);
      gl.setScissorTest(false);
      invalidate();
    };
  }, [gl, get, setEvents, invalidate]);

  // Measures the area left beside the drawer (or above it on a phone, where the
  // drawer spans nearly the full width as a bottom sheet) and sizes the camera to it.
  useLayoutEffect(() => {
    const panel = document.getElementById("dressing");
    const measure = () => {
      const rect = panel?.getBoundingClientRect();
      const phone = rect && rect.width >= size.width * 0.9;
      const width = Math.max(
        1,
        phone ? size.width : size.width - (rect?.width ?? 0),
      );
      const height = Math.max(
        1,
        phone ? size.height - rect.height : size.height,
      );
      stage.current = { width, height, bottom: size.height - height };
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      invalidate();
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (panel) observer.observe(panel);
    return () => observer.disconnect();
  }, [camera, invalidate, size.width, size.height]);

  // Positive priority takes over rendering: neither rooms nor NPCs are drawn.
  // Use the exposed part of the canvas, beside the drawer or above the sheet.
  useFrame(() => {
    const { width, height, bottom } = stage.current;
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.setClearColor("#35303b", 1);
    gl.clear();
    gl.setViewport(0, bottom, width, height);
    gl.setScissor(0, bottom, width, height);
    gl.setScissorTest(true);
    gl.render(scene, camera);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    invalidate();
  }, 2);

  return createPortal(
    <>
      <color attach="background" args={["#35303b"]} />
      <hemisphereLight args={["#ffffff", "#61596a", 1.6]} />
      <directionalLight position={[2, 4, 5]} color="#fff5ed" intensity={2.4} />
      <directionalLight position={[-3, 2, 2]} color="#e5eeff" intensity={1.2} />
      <directionalLight position={[0, 3, -3]} intensity={1.6} />
      <Suspense fallback={null}>
        <HumanDoll
          own
          still
          frozen={frozen}
          look={look}
          body={body}
          swim={swim}
          mood="idle"
          seed={0}
        />
        <PreviewReady />
      </Suspense>
      <OrbitControls
        ref={controls}
        camera={camera}
        domElement={gl.domElement}
        target={target}
        enablePan={false} // panning is by arrow keys (`useKeyPan`), clamped to PAN_LIMIT
        minDistance={0.65}
        maxDistance={7}
        minPolarAngle={0.25}
        maxPolarAngle={Math.PI - 0.25}
      />
    </>,
    scene,
    { camera, events: { enabled: false } },
  );
}
