// Downloaded street-food models: the instanced food carts, the ice-cream truck
// driving its street loop (`ICE_CREAM_ROUTE`), and the vendors as talking dolls
// when you are near. A 100 ms timer owns the UI/audio state (it fills
// `foodVendors`, which FoodVendorPanel.tsx reads, and runs the vendor sounds
// and the truck's jingle loop); the frame callback only moves meshes and sets
// a few canvas data attributes for tests. Rules and layout: game/city/street/vendors.ts.
import { Html, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import {
  FOOD_CARTS,
  FOOD_DRAW_RANGE,
  FOOD_NAMES,
  ICE_CREAM_ROUTE,
  visibleFoodVendors,
  canOrderFood,
  type FoodKind,
} from "../../../game/city/street/vendors.ts";
import { DEFAULT_LOOK } from "../../../game/avatar/look.ts";
import { jingleLevel } from "../../../audio/iceCream.ts";
import { setLoop } from "../../../audio/soundFiles.ts";
import { createVendorSoundPlayer } from "../../../audio/streetFoodSound.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { isSceneReady } from "../../world/ready.ts";
import { TalkingNpc } from "../../rooms/shared/TalkingNpc.tsx";
import { AssetSlot } from "../../rooms/shared/AssetBoundary.tsx";
import { partsOf, dimMeshes } from "./CityFurniture.tsx";
import { disposeInstanced } from "../dispose.ts";
import {
  cityHour,
  serviceIsOpen,
  useServiceStatus,
  useDaylight,
} from "../weather/daylight.ts";
import { boxMapped } from "../worldTexture.ts";
import { foodMotion, foodVendors, walkingForFood } from "./foodVendors.ts";

/** A 1x1 white map shared by every cart and truck mesh. */
// A shared neutral map enables boxMapped's weathering over vertex colors.
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE.needsUpdate = true;

/** The hot-dog cart's spot: an imported (Meshy) model replaces the kit cart there. */
const HOTDOG = FOOD_CARTS.find((cart) => cart.kind === "hot-dog");

/** This optional import can fail independently of the original vendor layer. */
function ImportedHotdog({
  player,
  ready,
}: {
  player: Player;
  ready: RefObject<boolean>;
}) {
  const gltf = useGLTF("/models/meshy/street/ny-hotdog-cart.glb");
  const meshes = useMemo(() => partsOf(gltf.scene, null, 1), [gltf]);
  const day = useDaylight();
  useEffect(() => {
    if (!HOTDOG) return;
    const matrix = new THREE.Matrix4().makeTranslation(
      HOTDOG.at[0],
      0.14,
      HOTDOG.at[1],
    );
    for (const mesh of meshes) {
      mesh.setMatrixAt(0, matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
    ready.current = true;
    return () => {
      ready.current = false;
      disposeInstanced(meshes, true);
    };
  }, [meshes, ready]);
  useEffect(() => dimMeshes(meshes, 1 - 0.55 * day.neon), [meshes, day.neon]);
  useFrame(() => {
    const visible =
      HOTDOG &&
      Math.hypot(HOTDOG.at[0] - player.pos.x, HOTDOG.at[1] - player.pos.z) <=
        FOOD_DRAW_RANGE;
    for (const mesh of meshes) mesh.count = visible ? 1 : 0;
  });
  return meshes.map((mesh) => <primitive key={mesh.uuid} object={mesh} />);
}

/** Carts, truck and vendors; `player` supplies the position for ranges and ordering. */
export function StreetFood({ player }: { player: Player }) {
  const assets = useGLTF([
    "/models/vendors/truck.glb",
    "/models/vendors/cart.glb",
  ]);
  // true once the imported hot-dog model is placed; the kit cart is skipped then
  const importedHotdog = useRef(false);
  const truck = useRef<THREE.Group>(null);
  const colors = useMemo(
    () => FOOD_CARTS.map((cart) => new THREE.Color(cart.color)),
    [],
  );
  const state = foodVendors.use();
  const parts = useMemo(
    () =>
      assets.map((gltf, i) => {
        const meshes = partsOf(
          gltf.scene,
          null,
          i === 1 ? FOOD_CARTS.length : 1,
        );
        for (const mesh of meshes) {
          if (mesh.material instanceof THREE.MeshStandardMaterial) {
            mesh.material.map = WHITE;
            boxMapped(mesh.material, 0.5, { weather: true });
          }
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          if (i === 1)
            for (let j = 0; j < FOOD_CARTS.length; j++)
              mesh.setColorAt(j, new THREE.Color(1, 1, 1));
        }
        return meshes;
      }),
    [assets],
  );
  const scratch = useMemo(() => new THREE.Object3D(), []);
  const day = useDaylight();
  const truckClosed = useServiceStatus("ice-cream");
  useEffect(() => {
    for (const meshes of parts) dimMeshes(meshes, 1 - 0.55 * day.neon);
  }, [parts, day.neon]);
  useEffect(() => {
    foodMotion.player = player;
    foodMotion.origin = null;
    foodMotion.active = false;
    const vendorSound = createVendorSoundPlayer();
    const tick = () => {
      if (!isSceneReady() || foodMotion.origin === null) return;
      const t = performance.now() / 1000 - foodMotion.origin;
      const pose = foodMotion.pose;
      ICE_CREAM_ROUTE.at(t, pose);
      const at: [number, number] = [player.pos.x, player.pos.z];
      const hour = cityHour();
      let near: FoodKind | null = canOrderFood(
        "ice-cream",
        at,
        pose,
        walkingForFood(),
        0,
        hour,
      )
        ? "ice-cream"
        : null;
      const vendors = visibleFoodVendors(at, 0, hour);
      const nearby = visibleFoodVendors(at);
      for (let i = 0; i < FOOD_CARTS.length; i++) {
        const c = FOOD_CARTS[i];
        if (!near && canOrderFood(c.kind, at, pose, walkingForFood(), 0, hour))
          near = c.kind;
      }
      const stop = serviceIsOpen("ice-cream") ? pose.stop : -1;
      const s = foodVendors.get();
      if (
        s.near !== near ||
        s.vendors !== vendors ||
        s.stop !== stop ||
        s.nearby !== nearby
      )
        foodVendors.set({ near, vendors, stop, nearby });
      vendorSound.update(at, t, hour);
      setLoop(
        "ice-cream-jingle",
        serviceIsOpen("ice-cream")
          ? jingleLevel(Math.hypot(pose.x - at[0], pose.z - at[1]))
          : 0,
      );
    };
    const timer = window.setInterval(tick, 100);
    return () => {
      window.clearInterval(timer);
      vendorSound.stop();
      setLoop("ice-cream-jingle", 0);
      foodMotion.player = null;
      foodMotion.origin = null;
      foodMotion.active = false;
      foodVendors.set({ near: null, vendors: 0, stop: -1, nearby: 0 });
      for (const meshes of parts) disposeInstanced(meshes, true);
    };
  }, [player, parts]);
  useFrame(({ gl }) => {
    if (!isSceneReady()) return;
    const now = performance.now() / 1000;
    if (foodMotion.origin === null) foodMotion.origin = now;
    const pose = foodMotion.pose;
    foodMotion.active = !truckClosed;
    ICE_CREAM_ROUTE.at(now - foodMotion.origin, pose);
    if (truck.current) {
      truck.current.visible =
        foodMotion.active &&
        Math.hypot(pose.x - player.pos.x, pose.z - player.pos.z) <
          FOOD_DRAW_RANGE;
      truck.current.position.set(pose.x, 0, pose.z);
      truck.current.rotation.y = pose.yaw;
    }
    let count = 0;
    for (let i = 0; i < FOOD_CARTS.length; i++) {
      const cart = FOOD_CARTS[i];
      if (
        Math.hypot(cart.at[0] - player.pos.x, cart.at[1] - player.pos.z) >
        FOOD_DRAW_RANGE
      )
        continue;
      scratch.position.set(cart.at[0], 0.14, cart.at[1]);
      scratch.rotation.set(0, 0, 0);
      scratch.updateMatrix();
      if (cart.kind === "hot-dog" && importedHotdog.current) continue;
      for (let k = 0; k < parts[1].length; k++) {
        parts[1][k].setMatrixAt(count, scratch.matrix);
        parts[1][k].setColorAt(count, colors[i]);
      }
      count++;
    }
    for (let k = 0; k < parts[1].length; k++) {
      const mesh = parts[1][k];
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    // Fixed strings only: no formatting or UI allocations in this callback.
    gl.domElement.dataset.streetFood = "ready";
    gl.domElement.dataset.hotdogModel = importedHotdog.current
      ? "imported"
      : "fallback";
    gl.domElement.dataset.iceCreamActive = foodMotion.active ? "true" : "false";
  });
  useEffect(() => {
    scratch.position.set(0, 0, 0);
    scratch.rotation.set(0, 0, 0);
    scratch.updateMatrix();
    for (const mesh of parts[0]) {
      mesh.setMatrixAt(0, scratch.matrix);
      mesh.count = 1;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [parts, scratch]);
  useEffect(() => {
    // note: the page's first canvas, assumed to be the game canvas
    const canvas = document.querySelector("canvas");
    if (canvas) {
      canvas.dataset.iceCreamStop = String(state.stop);
      canvas.dataset.foodNear = state.near ?? "";
      canvas.dataset.foodVendors = String(state.vendors);
    }
  }, [state.stop, state.near, state.vendors]);
  return (
    <>
      <group ref={truck}>
        {parts[0].map((mesh) => (
          <primitive key={mesh.uuid} object={mesh} />
        ))}
        {!truckClosed && (
          <Html position={[0, 3.4, 0]} center distanceFactor={16}>
            <span className="food-world-label">SCOOP LOOP</span>
          </Html>
        )}
      </group>
      {parts[1].map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <AssetSlot>
        <ImportedHotdog player={player} ready={importedHotdog} />
      </AssetSlot>
      {FOOD_CARTS.map((cart, index) =>
        (state.vendors & (1 << index)) !== 0 ? (
          <Suspense key={cart.kind} fallback={null}>
            <TalkingNpc
              key={cart.kind}
              name={FOOD_NAMES[cart.kind]}
              role="street-food-vendor"
              look={{
                ...DEFAULT_LOOK,
                hairStyle: "bob",
                outfit: "jeans",
                outfitColor: "#f2e6c8",
              }}
              mood="idle"
              at={[cart.at[0], 0.14, cart.at[1] - 1]}
              rot={0}
              seed={1400 + index}
              context={{}}
            />
            <Html
              position={[cart.at[0], 3, cart.at[1]]}
              center
              distanceFactor={16}
            >
              <span className="food-world-label">{FOOD_NAMES[cart.kind]}</span>
            </Html>
          </Suspense>
        ) : (state.nearby & (1 << index)) !== 0 ? (
          <ClosedCart key={cart.kind} cart={cart} />
        ) : null,
      )}
    </>
  );
}

/** A "closed" sign over a cart that is in range but outside its opening hours. */
function ClosedCart({ cart }: { cart: (typeof FOOD_CARTS)[number] }) {
  const closed = useServiceStatus(cart.kind);
  return (
    <Html position={[cart.at[0], 3, cart.at[1]]} center distanceFactor={16}>
      <span className="food-world-label">
        {FOOD_NAMES[cart.kind]} · {closed}
      </span>
    </Html>
  );
}
