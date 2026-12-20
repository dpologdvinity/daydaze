// The character studio shares HumanDoll, with local imports and camera/gizmo tools.
import { Suspense, useEffect, useMemo, useRef, type RefObject } from "react";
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
import { HumanDoll } from "../human/HumanDoll.tsx";
import { AppearanceEdits, type AppearancePart } from "../appearanceEdits.ts";
import { defaultPartEdit, type PartEdit } from "../appearanceSettings.ts";
import { isBone, isMesh } from "../../world/guards.ts";
import type { ImportedGlb } from "./importGlb.ts";
import type { LabSession } from "./session.ts";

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
  compare: boolean;
  onParts: (parts: AppearancePart[]) => void;
  onSelect: (key: string) => void;
  onEdit: (edit: PartEdit) => void;
  onBones: (names: string[]) => void;
};

function Camera({ view }: { view: View }) {
  const controls = useRef<OrbitImpl>(null);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const portrait = view.framing === "face";
    const distance = portrait ? 0.95 : 3.3;
    const y = portrait ? 1.58 : 1.05;
    camera.position.set(
      view.angle === "side" ? distance : 0,
      y,
      view.angle === "back" ? -distance : view.angle === "side" ? 0 : distance,
    );
    controls.current?.target.set(0, y, 0);
    controls.current?.update();
  }, [view, camera]);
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
  doll,
}: {
  asset: ImportedGlb;
  session: LabSession;
  onParts: (parts: AppearancePart[]) => void;
  doll: RefObject<THREE.Group | null>;
}) {
  const attached = useRef<THREE.Group>(null);
  const editor = useMemo(() => new AppearanceEdits(), []);
  const fitting = useMemo(() => {
    asset.scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(asset.scene);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const scale = 0.35 / Math.max(size.x, 0.001);
    return { center, scale };
  }, [asset]);
  useEffect(() => {
    editor.register(asset.key, asset.meshes);
    onParts(editor.list());
    return () => editor.dispose();
  }, [asset, editor, onParts]);
  useEffect(() => {
    // Root fitting is a group transform in studio meters; submesh edits use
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
    <group ref={attached}>
      <group
        name="imported-fitting"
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
          position={[0, session.attachment === "head" ? 0.06 : 0, 0]}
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

function FittingGizmo({
  selected,
  edit,
  mode,
  onEdit,
  imported,
}: {
  selected: string;
  edit: PartEdit;
  mode: GizmoMode;
  onEdit: (edit: PartEdit) => void;
  imported: ImportedGlb | null;
}) {
  const scene = useThree((s) => s.scene);
  const control = useRef<TransformImpl>(null);
  const proxy = useMemo(() => new THREE.Group(), []);
  const center = useMemo(() => {
    const bounds = new THREE.Box3();
    scene.updateMatrixWorld(true);
    scene.traverse((node) => {
      if (
        isMesh(node) &&
        (node.userData.appearancePart === selected ||
          node.userData.appearanceKey === selected)
      )
        bounds.union(new THREE.Box3().setFromObject(node));
    });
    return bounds.isEmpty()
      ? new THREE.Vector3(0, 1.4, 0)
      : bounds.getCenter(new THREE.Vector3());
  }, [scene, selected]);
  useEffect(() => {
    proxy.position.set(
      center.x + edit.position[0],
      center.y + edit.position[1],
      center.z + edit.position[2],
    );
    proxy.rotation.set(
      THREE.MathUtils.degToRad(edit.rotation[0]),
      THREE.MathUtils.degToRad(edit.rotation[1]),
      THREE.MathUtils.degToRad(edit.rotation[2]),
    );
    proxy.scale.set(...edit.scale);
  }, [proxy, center, edit]);
  return (
    <>
      <primitive object={proxy} />
      <TransformControls
        ref={control}
        object={proxy}
        mode={mode}
        size={0.7}
        onMouseUp={() => {
          if (imported?.key === selected) {
            // The imported group's own fitting remains independent of its attachment.
            onEdit({
              ...edit,
              position: [
                proxy.position.x - center.x,
                proxy.position.y - center.y,
                proxy.position.z - center.z,
              ],
              rotation: [
                THREE.MathUtils.radToDeg(proxy.rotation.x),
                THREE.MathUtils.radToDeg(proxy.rotation.y),
                THREE.MathUtils.radToDeg(proxy.rotation.z),
              ],
              scale: [
                Math.max(0.01, proxy.scale.x),
                Math.max(0.01, proxy.scale.y),
                Math.max(0.01, proxy.scale.z),
              ],
            });
          } else
            onEdit({
              ...edit,
              position: [
                proxy.position.x - center.x,
                proxy.position.y - center.y,
                proxy.position.z - center.z,
              ],
              rotation: [
                THREE.MathUtils.radToDeg(proxy.rotation.x),
                THREE.MathUtils.radToDeg(proxy.rotation.y),
                THREE.MathUtils.radToDeg(proxy.rotation.z),
              ],
              scale: [
                Math.max(0.01, proxy.scale.x),
                Math.max(0.01, proxy.scale.y),
                Math.max(0.01, proxy.scale.z),
              ],
            });
        }}
      />
    </>
  );
}

function Studio(props: Props) {
  const { onBones } = props;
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
  const compare = props.compare;
  useFrame(({ camera }) => {
    frames.current++;
    if (props.motion === "still") {
      for (const pose of frozen.current) {
        pose.bone.position.copy(pose.position);
        pose.bone.quaternion.copy(pose.quaternion);
      }
    }
    gl.domElement.dataset.labFrames = String(frames.current);
    gl.domElement.dataset.labReady =
      doll.current?.getObjectByName("lab-doll")?.userData.captureReady === true
        ? "true"
        : "false";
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
      <gridHelper args={[6, 24, "#5a5b6e", "#373846"]} />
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
            look={props.session.look}
            body={props.session.body}
            mood={props.motion === "dance" ? "dance" : "idle"}
            walk={props.motion === "walk" ? { speed: 0.8 } : undefined}
            own
            joins={false}
            capture
            name="lab-doll"
            appearance={
              compare
                ? { version: 1, parts: {}, bones: {} }
                : props.session.appearance
            }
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
          imported={props.imported}
        />
      )}
      <Camera view={props.view} />
    </>
  );
}

export function LabStage(props: Props) {
  return (
    <Canvas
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
