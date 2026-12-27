// The character studio shares HumanDoll, with local imports and camera/gizmo tools.
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  type MutableRefObject,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Environment,
  Lightformer,
  OrbitControls,
  TransformControls,
} from "@react-three/drei";
import type {
  OrbitControls as OrbitImpl,
  TransformControls as TransformImpl,
} from "three-stdlib";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import { HumanDoll } from "../human/HumanDoll.tsx";
import { useKeyPan } from "../useKeyPan.ts";
import { AppearanceEdits, type AppearancePart } from "../appearanceEdits.ts";
import {
  defaultPartEdit,
  EMPTY_APPEARANCE,
  type PartEdit,
} from "../appearanceSettings.ts";
import { isBone, isMesh } from "../../world/guards.ts";
import type { ImportedGlb } from "./importGlb.ts";
import type { LabSession } from "./session.ts";
import { ViewTools, type ViewMode } from "./viewTools.ts";

export type View = {
  angle: "front" | "side" | "back";
  framing: "body" | "face";
  revision: number;
};
export type GizmoMode = "translate" | "rotate" | "scale";
type Props = {
  session: LabSession;
  imported: ImportedGlb | null;
  selected: string;
  mode: GizmoMode;
  gizmo: boolean;
  motion: "still" | "idle" | "walk" | "dance";
  view: View;
  background: string;
  light: number;
  /** Draws the doll in a debug look (wireframe, X-ray, normals). */
  viewMode: ViewMode;
  /** Shows only the selected piece. */
  isolate: boolean;
  /** Spins the doll slowly. */
  turntable: boolean;
  /** Filled by the stage: a PNG data URL of the doll on a transparent background. */
  capture: MutableRefObject<(() => string) | null>;
  compare: boolean;
  bare: boolean;
  onParts: (parts: AppearancePart[]) => void;
  onSelect: (key: string) => void;
  onEdit: (edit: PartEdit) => void;
  onBones: (names: string[]) => void;
};

function Camera({ view }: { view: View }) {
  const controls = useRef<OrbitImpl>(null);
  const camera = useThree((s) => s.camera);
  const home = useMemo(() => new THREE.Vector3(0, 1.05, 0), []);
  useEffect(() => {
    const portrait = view.framing === "face";
    const distance = portrait ? 0.95 : 3.3;
    const y = portrait ? 1.58 : 1.05;
    camera.position.set(
      view.angle === "side" ? distance : 0,
      y,
      view.angle === "back" ? -distance : view.angle === "side" ? 0 : distance,
    );
    home.set(0, y, 0);
    controls.current?.target.copy(home);
    controls.current?.update();
  }, [view, camera, home]);
  useKeyPan(controls, camera, home);
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      minDistance={0.15}
      maxDistance={15}
      target={[0, 1.05, 0]}
    />
  );
}

function Imported({
  asset,
  session,
  onParts,
  onSelect,
  doll,
}: {
  asset: ImportedGlb;
  session: LabSession;
  onParts: (parts: AppearancePart[]) => void;
  onSelect: (key: string) => void;
  doll: RefObject<THREE.Group | null>;
}) {
  const attached = useRef<THREE.Group>(null);
  const editor = useMemo(() => new AppearanceEdits(), []);
  const fitting = asset.fit;
  useEffect(() => {
    editor.register(asset.key, asset.meshes);
    onParts(editor.list());
    return () => editor.dispose();
  }, [asset, editor, onParts]);
  useEffect(() => {
    // Root fitting is a group transform in studio meters; individual mesh edits use
    // native model units and the same geometry adapter as game assets.
    const parts = { ...session.appearance.parts };
    const rootEdit = parts[asset.key];
    if (rootEdit)
      parts[asset.key] = {
        ...rootEdit,
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
      };
    editor.update({ ...session.appearance, parts });
    for (const mesh of asset.meshes) {
      for (const [name, index] of Object.entries(
        mesh.morphTargetDictionary ?? {},
      )) {
        if (mesh.morphTargetInfluences)
          mesh.morphTargetInfluences[index] = session.morphs[name] ?? 0;
      }
    }
  }, [asset, editor, session]);
  const scratch = useMemo(
    () => ({
      at: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      rest: new THREE.Quaternion(),
      ready: false,
    }),
    [],
  );
  useFrame(() => {
    const group = attached.current;
    if (!group) return;
    if (session.attachment === "floor") {
      group.position.set(0, 0, 0);
      group.quaternion.identity();
      return;
    }
    const bone = doll.current?.getObjectByName(
      session.attachment === "head" ? "mixamorigHead" : "mixamorigSpine2",
    );
    if (!bone) return;
    bone.getWorldPosition(scratch.at);
    bone.getWorldQuaternion(scratch.q);
    if (!scratch.ready) {
      scratch.rest.copy(scratch.q).invert();
      scratch.ready = true;
    }
    group.position.copy(scratch.at);
    group.quaternion.copy(scratch.q).multiply(scratch.rest);
  });
  const edit = session.appearance.parts[asset.key] ?? defaultPartEdit();
  return (
    <group
      ref={attached}
      onPointerDown={(event) => {
        event.stopPropagation();
        onSelect(asset.key);
      }}
    >
      <group
        name="imported-fitting"
        userData={{ appearanceRoot: asset.key }}
        visible={edit.visible}
        position={edit.position}
        rotation={[
          THREE.MathUtils.degToRad(edit.rotation[0]),
          THREE.MathUtils.degToRad(edit.rotation[1]),
          THREE.MathUtils.degToRad(edit.rotation[2]),
        ]}
        scale={edit.scale}
      >
        <group
          position={[
            0,
            session.attachment === "head"
              ? 0.06
              : session.attachment === "floor"
                ? fitting.floorOffset
                : 0,
            0,
          ]}
          scale={fitting.scale}
        >
          <group
            position={[-fitting.center.x, -fitting.center.y, -fitting.center.z]}
          >
            <primitive object={asset.scene} dispose={null} />
          </group>
        </group>
      </group>
    </group>
  );
}

function findFittingSpace(scene: THREE.Scene, selected: string) {
  const selection: { space: THREE.Object3D | null; bounds: THREE.Box3 } = {
    space: null,
    bounds: new THREE.Box3(),
  };
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (node.userData.appearanceRoot === selected)
      selection.space = node.parent;
    if (!isMesh(node)) return;
    if (node.userData.appearanceKey === selected) selection.space = node;
    else if (node.userData.appearancePart === selected)
      selection.space ??= node.parent;
    else return;
    selection.bounds.union(new THREE.Box3().setFromObject(node, true));
  });
  return selection.bounds.isEmpty()
    ? null
    : {
        bounds: selection.bounds,
        basis: selection.space?.matrixWorld ?? new THREE.Matrix4(),
      };
}

function FittingGizmo({
  selected,
  edit,
  mode,
  onEdit,
}: {
  selected: string;
  edit: PartEdit;
  mode: GizmoMode;
  onEdit: (edit: PartEdit) => void;
}) {
  const scene = useThree((s) => s.scene);
  const control = useRef<TransformImpl>(null);
  const proxy = useMemo(() => new THREE.Group(), []);
  const measure = useRef(true);
  const frame = useMemo(
    () => ({
      origin: new THREE.Vector3(),
      toLocal: new THREE.Matrix3(),
      localRotation: new THREE.Quaternion(),
    }),
    [],
  );
  useEffect(() => {
    measure.current = true;
  }, [edit, selected]);
  const syncProxy = () => {
    if (!measure.current) return;
    const selection = findFittingSpace(scene, selected);
    if (!selection) return;
    measure.current = false;
    const { basis, bounds } = selection;
    frame.toLocal.setFromMatrix4(basis).invert();
    frame.localRotation.setFromRotationMatrix(
      new THREE.Matrix4().extractRotation(basis),
    );
    bounds.getCenter(frame.origin);
    proxy.position.copy(frame.origin);
    proxy.rotation.set(
      THREE.MathUtils.degToRad(edit.rotation[0]),
      THREE.MathUtils.degToRad(edit.rotation[1]),
      THREE.MathUtils.degToRad(edit.rotation[2]),
    );
    proxy.quaternion.premultiply(frame.localRotation);
    proxy.scale.set(...edit.scale);
    proxy.updateMatrixWorld(true);
  };
  useFrame(syncProxy);
  return (
    <>
      <primitive object={proxy} />
      <TransformControls
        ref={control}
        object={proxy}
        mode={mode}
        size={0.7}
        onMouseUp={() => {
          measure.current = true;
          const next = { ...edit };
          if (mode === "translate") {
            const delta = proxy.position
              .clone()
              .sub(frame.origin)
              .applyMatrix3(frame.toLocal);
            next.position = [
              THREE.MathUtils.clamp(edit.position[0] + delta.x, -10, 10),
              THREE.MathUtils.clamp(edit.position[1] + delta.y, -10, 10),
              THREE.MathUtils.clamp(edit.position[2] + delta.z, -10, 10),
            ];
          } else if (mode === "rotate") {
            const q = frame.localRotation
              .clone()
              .invert()
              .multiply(proxy.quaternion);
            const e = new THREE.Euler().setFromQuaternion(q);
            next.rotation = [
              THREE.MathUtils.radToDeg(e.x),
              THREE.MathUtils.radToDeg(e.y),
              THREE.MathUtils.radToDeg(e.z),
            ];
          } else {
            next.scale = [
              THREE.MathUtils.clamp(proxy.scale.x, 0.01, 20),
              THREE.MathUtils.clamp(proxy.scale.y, 0.01, 20),
              THREE.MathUtils.clamp(proxy.scale.z, 0.01, 20),
            ];
          }
          onEdit(next);
        }}
      />
    </>
  );
}

function Studio(props: Props) {
  const { onBones } = props;
  const walking = useMemo(() => ({ current: { speed: 0.8 } }), []);
  const doll = useRef<THREE.Group>(null);
  const frames = useRef(0);
  const known = useRef("");
  const frozen = useRef<
    {
      bone: THREE.Bone;
      position: THREE.Vector3;
      quaternion: THREE.Quaternion;
    }[]
  >([]);
  useEffect(() => {
    frozen.current = [];
    known.current = "";
    const timer = window.setInterval(() => {
      const root = doll.current;
      if (
        !root ||
        root.getObjectByName("lab-doll")?.userData.captureReady !== true
      )
        return;
      const names: string[] = [];
      const poses: {
        bone: THREE.Bone;
        position: THREE.Vector3;
        quaternion: THREE.Quaternion;
      }[] = [];
      root.traverse((node) => {
        if (!isBone(node)) return;
        names.push(node.name);
        poses.push({
          bone: node,
          position: node.position.clone(),
          quaternion: node.quaternion.clone(),
        });
      });
      if (known.current !== names.join(",")) {
        known.current = names.join(",");
        onBones(names);
        frozen.current = poses;
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [props.motion, props.session.look.body, onBones]);
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  const compare = props.compare;
  const tools = useMemo(() => new ViewTools(), []);
  useEffect(() => () => tools.dispose(), [tools]);
  const only = props.isolate && props.selected ? props.selected : null;
  // an on-demand canvas draws again when a view tool changes
  useEffect(() => invalidate(), [props.viewMode, only, tools, invalidate]);
  useFrame((_, dt) => {
    const root = doll.current;
    if (!root) return;
    tools.apply(root, props.viewMode, only);
    if (props.turntable) root.rotation.y += dt * 0.8;
    else root.rotation.y = 0;
    // after the doll's own frame hook (it resets the body's visibility in the
    // lab), before the render at priority 1
  }, 0.5);
  const { capture } = props;
  const grid = useRef<THREE.GridHelper>(null);
  useEffect(() => {
    capture.current = () => {
      // the studio background and floor grid stay out of the shot
      const background = scene.background;
      const clear = gl.getClearColor(new THREE.Color());
      const alpha = gl.getClearAlpha();
      const gridShown = grid.current?.visible ?? false;
      scene.background = null;
      if (grid.current) grid.current.visible = false;
      gl.setClearColor(0x000000, 0);
      gl.render(scene, get().camera);
      const url = gl.domElement.toDataURL("image/png");
      scene.background = background;
      if (grid.current) grid.current.visible = gridShown;
      gl.setClearColor(clear, alpha);
      invalidate();
      return url;
    };
    return () => {
      capture.current = null;
    };
  }, [capture, scene, gl, get, invalidate]);
  const previewLook = useMemo<Look>(
    () =>
      props.imported &&
      props.session.attachment === "head" &&
      props.session.hideGameHair &&
      !compare
        ? { ...props.session.look, hairStyle: "bald" }
        : props.session.look,
    [
      props.imported,
      props.session.attachment,
      props.session.hideGameHair,
      props.session.look,
      compare,
    ],
  );
  useFrame(({ camera }) => {
    frames.current++;
    if (props.motion === "still") {
      for (const pose of frozen.current) {
        pose.bone.position.copy(pose.position);
        pose.bone.quaternion.copy(pose.quaternion);
      }
    }
    gl.domElement.dataset.labReady =
      doll.current?.getObjectByName("lab-doll")?.userData.captureReady === true
        ? "true"
        : "false";
    if (
      props.motion === "still" &&
      (gl.domElement.dataset.labReady !== "true" || frames.current < 12)
    )
      invalidate();
    gl.render(scene, camera);
  }, 1);
  return (
    <>
      <color attach="background" args={[props.background]} />
      <Environment resolution={32}>
        <Lightformer
          position={[0, 3, 4]}
          scale={[5, 4, 1]}
          intensity={props.light}
        />
        <Lightformer
          position={[-3, 2, -2]}
          scale={[3, 3, 1]}
          intensity={props.light * 0.6}
        />
      </Environment>
      <ambientLight intensity={0.5 * props.light} />
      <directionalLight position={[2, 4, 4]} intensity={1.3 * props.light} />
      <directionalLight position={[-3, 2, -2]} intensity={0.5 * props.light} />
      <gridHelper ref={grid} args={[6, 24, "#5a5b6e", "#373846"]} />
      <group
        ref={doll}
        onPointerDown={(event) => {
          const key: unknown = event.object.userData.appearancePart;
          if (typeof key === "string") {
            event.stopPropagation();
            props.onSelect(key);
          }
        }}
      >
        <Suspense fallback={null}>
          <HumanDoll
            look={previewLook}
            body={props.session.body}
            mood={props.motion === "dance" ? "dance" : "idle"}
            walk={props.motion === "walk" ? walking : undefined}
            own
            joins={false}
            capture={props.motion === "still"}
            bare={props.bare}
            name="lab-doll"
            appearance={compare ? EMPTY_APPEARANCE : props.session.appearance}
            onAppearanceParts={props.onParts}
          />
        </Suspense>
      </group>
      {props.imported && !compare && (
        <Imported
          key={`${props.imported.key}:${props.session.attachment}`}
          asset={props.imported}
          session={props.session}
          doll={doll}
          onParts={props.onParts}
          onSelect={props.onSelect}
        />
      )}
      {props.gizmo && props.selected && !compare && (
        <FittingGizmo
          key={props.selected}
          selected={props.selected}
          edit={
            props.session.appearance.parts[props.selected] ?? defaultPartEdit()
          }
          mode={props.mode}
          onEdit={props.onEdit}
        />
      )}
      <Camera view={props.view} />
    </>
  );
}

export function LabStage(props: Props) {
  return (
    <Canvas
      frameloop={
        props.motion === "still" && !props.turntable ? "demand" : "always"
      }
      dpr={1}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      camera={{ position: [0, 1.05, 3.3], fov: 40, near: 0.02, far: 50 }}
    >
      <Suspense fallback={null}>
        <Studio {...props} />
      </Suspense>
    </Canvas>
  );
}
