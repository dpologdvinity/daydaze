// The dev panel's half inside the Canvas: samples gl.info twice a second,
// applies the view switches (wireframe, grid, half res, pause, free cam),
// handles shift+click picking (the inspector's selection, outlined in
// yellow), the teleport and "look at", and exposes `__dd` to the console.
// Development only; see DevTools.tsx.
import { OrbitControls, TransformControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { clampToArea, type WalkArea } from "../../../game/area.ts";
import { placePlayer, type Player } from "../PlayerController.tsx";
import {
  clearCamOverride,
  formatCamOverride,
  getCamOverride,
  setCamOverride,
} from "../camOverride.ts";
import { pushSample } from "./format.ts";
import { diffLedger } from "./inspectorUtil.ts";
import {
  applyWireframe,
  countLights,
  countObjects,
  objectBox,
  objectPath,
} from "./sceneUtil.ts";
import { cameraHold } from "../cameraHold.ts";
import { computeCameraPreset, stepTurntableOrbit } from "./cameraPresets.ts";
import { ColdReachOverlay } from "./ColdReachOverlay.tsx";
import { DebugOverlays } from "./DebugOverlays.tsx";
import { mountedWalkers } from "../cold.ts";
import { readTransform, transformJsx } from "./transform.ts";
import {
  actions,
  applyPendingTeleport,
  canvas,
  devState,
  nearestNpcTarget,
  patch,
  useDev,
  useFreeCam,
} from "./store.ts";

/**
 * Mounted inside the Canvas by World (development only). `player` and `area`
 * are the current room's, so teleports clamp to its walkable area. Renders
 * the overlays, the free-camera controls and the transform gizmo; everything
 * else is side effects on the store (`patch`, `canvas`, `actions`).
 */
export function DevProbe({ player, area }: { player: Player; area: WalkArea }) {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const setDpr = useThree((s) => s.setDpr);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const {
    wireframe,
    helpers,
    halfRes,
    dprOverride,
    paused,
    selection,
    gizmoMode,
  } = useDev();
  // frames counted since `since` (ms), for the twice-a-second stats sample
  const tick = useRef({ frames: 0, since: performance.now() });
  // a camera preset flight under way: where to end up, and seconds left
  const presetAnim = useRef<{
    eye: THREE.Vector3;
    look: THREE.Vector3;
    left: number;
  } | null>(null);
  const scratchEye = useMemo(() => new THREE.Vector3(), []);
  // the selection's outline, kept on it every frame so it follows a moving
  // doll or an edit from the inspector
  const box = useMemo(() => {
    const helper = new THREE.Box3Helper(new THREE.Box3(), 0xffff00);
    for (const m of [helper.material].flat()) m.depthTest = false;
    helper.renderOrder = 999;
    return helper;
  }, []);
  useEffect(() => {
    if (!selection) return;
    scene.add(box);
    return () => {
      box.removeFromParent();
    };
  }, [scene, box, selection]);
  useEffect(() => () => box.dispose(), [box]);
  // per frame: keep the selection outline on its object, drive the free
  // camera (preset flight or turntable), then sample the stats every 500 ms
  useFrame(({ camera, controls }, delta) => {
    const cur = devState();
    const sel = cur.selection;
    if (sel) objectBox(sel.object, sel.instanceId, box.box);
    if (cur.freeCam && controls instanceof OrbitControlsImpl) {
      const anim = presetAnim.current;
      if (anim) {
        const dt = Math.min(delta, 0.1);
        const alpha = dt >= anim.left ? 1 : Math.min(1, dt * 8);
        camera.position.lerp(anim.eye, alpha);
        controls.target.lerp(anim.look, alpha);
        controls.update();
        anim.left -= dt;
        if (anim.left <= 0) {
          camera.position.copy(anim.eye);
          controls.target.copy(anim.look);
          controls.update();
          presetAnim.current = null;
        }
      } else if (cur.turntable) {
        const next = stepTurntableOrbit(
          [camera.position.x, camera.position.y, camera.position.z],
          [controls.target.x, controls.target.y, controls.target.z],
          Math.min(delta, 0.1),
          cur.turntableSpeed,
        );
        scratchEye.set(next[0], next[1], next[2]);
        camera.position.copy(scratchEye);
        controls.update();
      }
    } else if (presetAnim.current) {
      presetAnim.current = null;
    }
    const t = tick.current;
    t.frames++;
    const now = performance.now();
    const elapsed = now - t.since;
    if (elapsed < 500) return;
    const fps = Math.round((t.frames * 1000) / elapsed);
    const ms = Number((elapsed / t.frames).toFixed(1));
    const geometries = gl.info.memory.geometries;
    const textures = gl.info.memory.textures;
    patch({
      fps,
      camera: camera.position
        .toArray()
        .map((n) => n.toFixed(1))
        .join(", "),
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      geometries,
      textures,
      programs: gl.info.programs?.length ?? 0,
      geoBaseline: cur.geoBaseline ?? geometries,
      texBaseline: cur.texBaseline ?? textures,
      fpsHistory: pushSample(cur.fpsHistory, fps, 60),
      msHistory: pushSample(cur.msHistory, ms, 60),
      lights: countLights(scene),
      objects: countObjects(scene),
      player: `${player.pos.x.toFixed(2)}, ${player.pos.z.toFixed(2)}`,
      playerYaw: Number(player.yaw.toFixed(2)),
    });
    t.frames = 0;
    t.since = now;
    // reapplied each tick so meshes that stream in join the wireframe
    if (devState().wireframe) applyWireframe(scene, true);
  });
  // wireframe on or off for the whole scene when the switch changes
  useEffect(() => applyWireframe(scene, wireframe), [scene, wireframe]);
  useEffect(() => {
    if (!helpers) return;
    const grid = new THREE.GridHelper(100, 100);
    const axes = new THREE.AxesHelper(5);
    // drawn over everything: the ground sits at y 0 and would hide them
    for (const helper of [grid, axes]) {
      for (const m of [helper.material].flat()) m.depthTest = false;
      helper.renderOrder = 999;
    }
    scene.add(grid, axes);
    return () => {
      scene.remove(grid, axes);
      grid.dispose();
      axes.dispose();
    };
  }, [scene, helpers]);
  // a new scene (room) restarts the memory baselines from its first sample
  useEffect(() => {
    patch({ geoBaseline: null, texBaseline: null });
  }, [scene]);
  // pixel-ratio override (or 0.5 for half res), restored on cleanup
  useEffect(() => {
    if (dprOverride === null && !halfRes) return;
    const before = get().viewport.dpr;
    setDpr(dprOverride !== null ? dprOverride : 0.5);
    return () => setDpr(before);
  }, [dprOverride, halfRes, get, setDpr]);
  // "never" also stops this probe's frames, so only the panel can resume.
  // Resuming restores the loop the scene chose: forcing "always" here would
  // keep a ?still=1 scene (and the frame cap's "demand") drawing nonstop in
  // every dev and Playwright run, starving the page on software WebGL.
  useEffect(() => {
    const statsTick = tick.current;
    statsTick.frames = 0;
    statsTick.since = performance.now();
    if (!paused) return;
    const before = get().frameloop;
    setFrameloop("never");
    return () => {
      statsTick.frames = 0;
      statsTick.since = performance.now();
      setFrameloop(before);
    };
  }, [paused, get, setFrameloop]);
  // console handles, and the hook the Three.js Developer Tools extension
  // listens for, so it can see this R3F scene and renderer
  useEffect(() => {
    const dd: Record<string, unknown> & { pick: THREE.Object3D | null } = {
      THREE,
      scene,
      gl,
      get,
      player,
      pick: null,
      get cam() {
        return formatCamOverride(getCamOverride());
      },
      getCam: () => getCamOverride(),
      setCam: (spec: unknown) => setCamOverride(spec),
      clearCam: () => clearCamOverride(),
      /** The camera's world position, for tests and the console. */
      eye: () => get().camera.position.toArray(),
      /** Who holds the camera (a room's shot), or null. */
      hold: () => cameraHold.by,
      pinCam: () => {
        const { camera, controls } = get();
        const eye = camera.position;
        const target =
          controls instanceof OrbitControlsImpl ? controls.target : undefined;
        const look = target ?? new THREE.Vector3(0, 0, 0);
        return setCamOverride({ eye, look });
      },
    };
    Object.assign(window, { __dd: dd });
    canvas.scene = scene;
    canvas.gl = gl;
    canvas.camera = () => get().camera;
    canvas.lookTarget = () => {
      const { controls } = get();
      return controls instanceof OrbitControlsImpl ? controls.target : null;
    };
    canvas.playerPose = () => ({
      pos: `${player.pos.x.toFixed(2)},${player.pos.z.toFixed(2)}`,
      yaw: player.yaw,
    });
    // the extension's hook is an EventTarget on window; it takes the object
    const hook: unknown = Reflect.get(window, "__THREE_DEVTOOLS__");
    if (hook instanceof EventTarget) {
      hook.dispatchEvent(new CustomEvent("observe", { detail: scene }));
      hook.dispatchEvent(new CustomEvent("observe", { detail: gl }));
    }
    // shift+click selects what is under the cursor for the inspector, logs
    // it and keeps it as __dd.pick; shift+click on empty sky clears it
    const el = gl.domElement;
    const onDown = (e: PointerEvent) => {
      if (!e.shiftKey) return;
      const { camera, raycaster } = get();
      const r = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster
        .intersectObjects(scene.children, true)
        .find((h) => h.object !== box);
      if (!hit) {
        patch({ selection: null });
        return;
      }
      dd.pick = hit.object;
      const instanceId = hit.instanceId ?? null;
      patch({ selection: { object: hit.object, instanceId } });
      const size = objectBox(hit.object, instanceId, new THREE.Box3()).getSize(
        new THREE.Vector3(),
      );
      console.log(
        "[dev pick]",
        objectPath(hit.object),
        hit.instanceId === undefined ? "" : `instance ${hit.instanceId}`,
        { point: hit.point.toArray(), size: size.toArray() },
        hit.object,
      );
    };
    el.addEventListener("pointerdown", onDown);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      canvas.playerPose = () => null;
    };
  }, [scene, box, gl, get, player]);
  // teleport: put the doll where the middle of the view meets the floor
  // (y 0), clamped to the room's walkable area; not while seated or riding
  useEffect(() => {
    actions.teleport = () => {
      if (player.seat || player.ride) return;
      const { camera, raycaster } = get();
      raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const p = raycaster.ray.intersectPlane(floor, new THREE.Vector3());
      if (!p) return;
      placePlayer(player, ...clampToArea(area, [p.x, p.z]));
    };
    actions.teleportTo = (x, z, yaw) => {
      if (
        player.seat ||
        player.ride ||
        !Number.isFinite(x) ||
        !Number.isFinite(z)
      )
        return;
      placePlayer(player, ...clampToArea(area, [x, z]));
      if (yaw !== undefined && Number.isFinite(yaw)) {
        player.walk.yaw = yaw;
        player.yaw = yaw;
        player.before.yaw = yaw;
      }
    };
    actions.teleportToNearestNpc = () => {
      if (player.seat || player.ride) return false;
      const target = nearestNpcTarget(
        player.pos.x,
        player.pos.z,
        mountedWalkers.values(),
      );
      if (!target) return false;
      placePlayer(player, ...clampToArea(area, [target.x, target.z]));
      player.walk.yaw = target.yaw;
      player.yaw = target.yaw;
      player.before.yaw = target.yaw;
      return true;
    };
    // a jump from another room parked its teleport until this room mounted
    applyPendingTeleport();
    return () => {
      actions.teleport = null;
      actions.teleportTo = null;
      actions.teleportToNearestNpc = null;
    };
  }, [player, area, get]);
  // step one frame while paused, and reset the leak-watch baselines
  useEffect(() => {
    actions.stepFrame = () => {
      if (devState().paused) {
        setFrameloop("demand");
        get().invalidate();
        requestAnimationFrame(() => {
          if (devState().paused) setFrameloop("never");
        });
        return;
      }
      gl.render(scene, get().camera);
    };
    actions.resetMemoryBaseline = () => {
      patch({
        geoBaseline: gl.info.memory.geometries,
        texBaseline: gl.info.memory.textures,
      });
    };
    return () => {
      actions.stepFrame = null;
      actions.resetMemoryBaseline = null;
    };
  }, [scene, gl, get, setFrameloop]);
  // look at: free cam on, orbiting the selection from a little way off
  useEffect(() => {
    actions.focus = () => {
      const sel = devState().selection;
      if (!sel) return;
      const b = objectBox(sel.object, sel.instanceId, new THREE.Box3());
      const center = b.getCenter(new THREE.Vector3());
      const reach = Math.max(2, b.getSize(new THREE.Vector3()).length());
      // the camera rig's own orbit controls give way to the free cam's on
      // the next render; aim once the free cam's are the ones in charge
      const rigControls = devState().freeCam ? null : get().controls;
      patch({ freeCam: true });
      let tries = 30;
      const aim = () => {
        const { camera, controls } = get();
        if (controls instanceof OrbitControlsImpl && controls !== rigControls) {
          const away = camera.position.clone().sub(center).normalize();
          camera.position.copy(center).addScaledVector(away, reach);
          controls.target.copy(center);
          controls.update();
        } else if (tries-- > 0) {
          requestAnimationFrame(aim);
        }
      };
      aim();
    };
    // fly the free camera to a preset around the selection (or the player)
    actions.applyPreset = (preset) => {
      const sel = devState().selection;
      const target = sel
        ? (() => {
            const b = objectBox(sel.object, sel.instanceId, new THREE.Box3());
            const center = b.getCenter(new THREE.Vector3());
            return { x: center.x, y: b.min.y, z: center.z, yaw: player.yaw };
          })()
        : { x: player.pos.x, y: 0, z: player.pos.z, yaw: player.yaw };
      const shot = computeCameraPreset(preset, target);
      const rigControls = devState().freeCam ? null : get().controls;
      patch({ freeCam: true, turntable: false });
      let tries = 30;
      const start = () => {
        const { controls } = get();
        if (controls instanceof OrbitControlsImpl && controls !== rigControls) {
          presetAnim.current = {
            eye: new THREE.Vector3(...shot.eye),
            look: new THREE.Vector3(...shot.look),
            left: 0.35,
          };
        } else if (tries-- > 0) {
          requestAnimationFrame(start);
        }
      };
      start();
    };
    return () => {
      actions.focus = null;
      actions.applyPreset = null;
    };
  }, [get, player]);
  const freeCam = useFreeCam();
  return (
    <>
      <ColdReachOverlay player={player} />
      <DebugOverlays area={area} />
      {freeCam ? <OrbitControls makeDefault /> : null}
      {selection && selection.instanceId === null && gizmoMode !== "off" ? (
        <TransformControls
          object={selection.object}
          mode={gizmoMode}
          onMouseDown={() => {
            const controls = get().controls;
            if (controls instanceof OrbitControlsImpl) controls.enabled = false;
          }}
          onMouseUp={() => {
            const controls = get().controls;
            if (controls instanceof OrbitControlsImpl) controls.enabled = true;
            const sel = devState().selection;
            if (sel && sel.instanceId === null) {
              diffLedger.record({
                uuid: sel.object.uuid,
                path: objectPath(sel.object),
                jsx: transformJsx(readTransform(sel)),
              });
              patch({});
            }
          }}
        />
      ) : null}
    </>
  );
}
