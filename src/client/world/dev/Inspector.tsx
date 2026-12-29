// The dev panel's inspector: what shift+click (or the scene tree) selected,
// with its transform, visibility and first material open for live edits.
// Edits only touch the running scene; "Copy JSX" hands a transform back for
// the source. Development only.
import * as THREE from "three";
import {
  countMaterialUsers,
  diffLedger,
  geometryStats,
  materialTextures,
} from "./inspectorUtil.ts";
import { objectBox, objectPath } from "./sceneUtil.ts";
import {
  actions,
  canvas,
  patch,
  useDev,
  type GizmoMode,
  type Selection,
} from "./store.ts";
import {
  readTransform,
  transformJsx,
  writeTransform,
  type TransformPart,
} from "./transform.ts";
import { CopyButton, Section, SliderRow } from "./widgets.tsx";

/** The transform parts in row order, and the axes of each (index into x, y, z). */
const PARTS: readonly TransformPart[] = ["position", "rotation", "scale"];
const AXES = [0, 1, 2] as const;
const AXIS_LABELS = ["X", "Y", "Z"] as const;
/** Gizmo buttons; "off" hides the transform handles. */
const GIZMO_MODES: readonly { id: GizmoMode; label: string }[] = [
  { id: "off", label: "Off" },
  { id: "translate", label: "Translate" },
  { id: "rotate", label: "Rotate" },
  { id: "scale", label: "Scale" },
];

// Solo hides every direct child of the scene except the one holding the target.
// `soloStash` remembers each child's own visibility to restore, and `soloTarget`
// is the soloed object (null when not soloing). Module-level so it outlives
// re-renders; objects from a room that unmounted just stay in the map until
// the next restore.
const soloStash = new Map<THREE.Object3D, boolean>();
let soloTarget: THREE.Object3D | null = null;

/** Puts every soloed scene child back to its remembered visibility. */
function restoreSolo(): void {
  for (const [obj, wasVisible] of soloStash) {
    obj.visible = wasVisible;
  }
  soloStash.clear();
  soloTarget = null;
}

/** The direct child of `scene` that contains `target` (or is it); null if it is not in the scene. */
function topSceneChild(
  scene: THREE.Scene,
  target: THREE.Object3D,
): THREE.Object3D | null {
  let cur: THREE.Object3D | null = target;
  while (cur && cur.parent !== scene) {
    cur = cur.parent;
  }
  return cur;
}

/** Solo `target` (hide the rest of the scene) or, if already soloed, undo it. */
function toggleSolo(target: THREE.Object3D): void {
  if (soloTarget === target) {
    restoreSolo();
    patch({});
    return;
  }
  restoreSolo();
  const scene = canvas.scene;
  if (!scene) return;
  const keep = topSceneChild(scene, target);
  if (!keep) return;
  for (const child of scene.children) {
    soloStash.set(child, child.visible);
    child.visible = child === keep;
  }
  soloTarget = target;
  patch({});
}

/** The first material of a mesh, line or points; null for anything else. */
function materialOf(o: THREE.Object3D): THREE.Material | null {
  if (
    o instanceof THREE.Mesh ||
    o instanceof THREE.Line ||
    o instanceof THREE.Points
  ) {
    const m: unknown = Array.isArray(o.material) ? o.material[0] : o.material;
    return m instanceof THREE.Material ? m : null;
  }
  return null;
}

/** A color picker bound to a material's color (or emissive). */
function ColorField({ label, color }: { label: string; color: THREE.Color }) {
  return (
    <label className="dp-chip" style={{ gap: 6 }}>
      <input
        type="color"
        className="dp-color"
        value={`#${color.getHexString()}`}
        onChange={(e) => {
          color.set(e.target.value);
          patch({});
        }}
      />
      <span>{label}</span>
      <span className="dp-mono dp-muted" style={{ fontSize: 10 }}>
        #{color.getHexString()}
      </span>
    </label>
  );
}

/** Live-editable material: colors, roughness, metalness, opacity, wireframe, sidedness and its textures. Edits change the shared material, so every user of it changes. */
function MaterialFields({ material }: { material: THREE.Material }) {
  const users = canvas.scene ? countMaterialUsers(canvas.scene, material) : 0;
  const textures = materialTextures(material);
  return (
    <div className="dp-card">
      <div className="dp-row" style={{ justifyContent: "space-between" }}>
        <span style={{ fontWeight: 600 }}>
          {material.type}
          {material.name ? ` “${material.name}”` : ""}
        </span>
        <span className="dp-muted" style={{ fontSize: 10 }}>
          {users} user{users === 1 ? "" : "s"}
        </span>
      </div>
      <div className="dp-row">
        {"color" in material && material.color instanceof THREE.Color && (
          <ColorField label="Color" color={material.color} />
        )}
        {"emissive" in material && material.emissive instanceof THREE.Color && (
          <ColorField label="Emissive" color={material.emissive} />
        )}
      </div>
      {material instanceof THREE.MeshStandardMaterial && (
        <>
          <SliderRow
            label="Roughness"
            min={0}
            max={1}
            step={0.01}
            value={material.roughness}
            onChange={(v) => {
              material.roughness = v;
              patch({});
            }}
          />
          <SliderRow
            label="Metalness"
            min={0}
            max={1}
            step={0.01}
            value={material.metalness}
            onChange={(v) => {
              material.metalness = v;
              patch({});
            }}
          />
        </>
      )}
      <SliderRow
        label="Opacity"
        min={0}
        max={1}
        step={0.01}
        value={material.opacity}
        onChange={(v) => {
          material.opacity = v;
          material.transparent = v < 1 || material.transparent;
          material.needsUpdate = true;
          patch({});
        }}
      />
      <div className="dp-row">
        {"wireframe" in material && typeof material.wireframe === "boolean" && (
          <label className="dp-chip" data-checked={material.wireframe}>
            <input
              type="checkbox"
              checked={material.wireframe}
              onChange={(e) => {
                material.wireframe = e.target.checked;
                patch({});
              }}
            />
            <span>Wireframe</span>
          </label>
        )}
        <label
          className="dp-chip"
          data-checked={material.side === THREE.DoubleSide}
        >
          <input
            type="checkbox"
            checked={material.side === THREE.DoubleSide}
            onChange={(e) => {
              material.side = e.target.checked
                ? THREE.DoubleSide
                : THREE.FrontSide;
              material.needsUpdate = true;
              patch({});
            }}
          />
          <span>Double-sided</span>
        </label>
      </div>
      {textures.length > 0 && (
        <div style={{ marginTop: 4 }}>
          <div className="dp-label" style={{ marginBottom: 2 }}>
            Textures ({textures.length})
          </div>
          {textures.map((tex) => (
            <div
              key={tex.slot}
              className="dp-row dp-mono"
              style={{
                justifyContent: "space-between",
                fontSize: 10,
                gap: 6,
              }}
            >
              <span>{tex.slot}</span>
              <span className="dp-muted">
                {tex.width > 0 && tex.height > 0
                  ? `${tex.width}×${tex.height}`
                  : "—"}{" "}
                · {tex.wrap}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The selected object: path, geometry stats, transform inputs, gizmo, and action buttons. Every transform edit is recorded in the diff ledger. */
function SelectionFields({ sel }: { sel: Selection }) {
  const { gizmoMode } = useDev();
  const t = readTransform(sel);
  const material = materialOf(sel.object);
  const path = objectPath(sel.object);
  const stats = geometryStats(sel.object);
  const size = objectBox(sel.object, sel.instanceId, new THREE.Box3()).getSize(
    new THREE.Vector3(),
  );
  const isSoloed = soloTarget === sel.object;
  const recordEdit = () => {
    diffLedger.record({
      uuid: sel.object.uuid,
      path,
      jsx: transformJsx(readTransform(sel)),
    });
  };
  return (
    <>
      <div className="dp-card">
        <div
          className="dp-mono"
          style={{ wordBreak: "break-all", fontSize: 10.5 }}
        >
          {path}
          {sel.instanceId !== null && (
            <span className="dp-muted"> · instance {sel.instanceId}</span>
          )}
        </div>
        {stats && (
          <div className="dp-muted dp-mono" style={{ fontSize: 10 }}>
            {stats.vertices.toLocaleString()} vertices ·{" "}
            {stats.triangles.toLocaleString()} tris
            {stats.instances > 1 ? ` · ${stats.instances} inst` : ""} ·{" "}
            {size.x.toFixed(2)}×{size.y.toFixed(2)}×{size.z.toFixed(2)} m
          </div>
        )}
        {PARTS.map((part) => (
          <div key={part} className="dp-transform-row">
            <span className="dp-label" style={{ textTransform: "capitalize" }}>
              {part}
            </span>
            {AXES.map((axis) => (
              <label key={axis} className="dp-axis-field">
                <span className="dp-axis-tag" data-axis={axis}>
                  {AXIS_LABELS[axis]}
                </span>
                <input
                  type="number"
                  className="dp-axis-input"
                  aria-label={`${part} ${"xyz"[axis]}`}
                  step={part === "rotation" ? 5 : 0.1}
                  value={t[part][axis]}
                  onChange={(e) => {
                    writeTransform(sel, part, axis, e.target.valueAsNumber);
                    recordEdit();
                    patch({});
                  }}
                />
              </label>
            ))}
          </div>
        ))}
        {sel.instanceId === null && (
          <div className="dp-row" style={{ marginTop: 2, gap: 4 }}>
            <span className="dp-label" style={{ marginRight: 2 }}>
              Gizmo
            </span>
            {GIZMO_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className="dp-btn dp-btn-sm"
                data-active={gizmoMode === m.id}
                onClick={() => patch({ gizmoMode: m.id })}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
        <div className="dp-row" style={{ marginTop: 2 }}>
          {sel.instanceId === null && (
            <label className="dp-chip" data-checked={sel.object.visible}>
              <input
                type="checkbox"
                checked={sel.object.visible}
                onChange={(e) => {
                  sel.object.visible = e.target.checked;
                  patch({});
                }}
              />
              <span>Visible</span>
            </label>
          )}
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={isSoloed}
            onClick={() => toggleSolo(sel.object)}
          >
            {isSoloed ? "Exit solo" : "Solo"}
          </button>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => actions.focus?.()}
          >
            Look at
          </button>
          <CopyButton
            label="Copy JSX"
            getText={() => {
              const jsx = transformJsx(t);
              console.log("[dev jsx]", jsx);
              return jsx;
            }}
          />
          <CopyButton label="Copy path" getText={() => path} />
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              writeTransform(sel, "scale", 0, 1);
              writeTransform(sel, "scale", 1, 1);
              writeTransform(sel, "scale", 2, 1);
              recordEdit();
              patch({});
            }}
          >
            Reset scale
          </button>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              Object.assign(window, { $sel: sel.object });
              console.log("[dev] $sel =", sel.object);
            }}
          >
            Log $sel
          </button>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              restoreSolo();
              patch({ selection: null });
            }}
          >
            Clear
          </button>
        </div>
      </div>
      {material && <MaterialFields material={material} />}
    </>
  );
}

/** The Inspector section: the selection's fields, plus the ledger of edited transforms with copy and clear. */
export function Inspector() {
  const { selection } = useDev();
  const editCount = diffLedger.size();
  return (
    <Section title="Inspector">
      {selection ? (
        <SelectionFields sel={selection} />
      ) : (
        <div className="dp-muted" style={{ fontSize: 11 }}>
          Shift+click any object in the 3D view or pick one from the scene graph
          above to inspect it.
        </div>
      )}
      {editCount > 0 && (
        <div className="dp-card" style={{ marginTop: 4 }}>
          <div className="dp-row" style={{ justifyContent: "space-between" }}>
            <span className="dp-label">Edited objects ({editCount})</span>
            <div className="dp-row" style={{ gap: 4 }}>
              <CopyButton
                label="Copy all edits"
                getText={() => diffLedger.format()}
              />
              <button
                type="button"
                className="dp-btn dp-btn-sm"
                onClick={() => {
                  diffLedger.clear();
                  patch({});
                }}
              >
                Clear ledger
              </button>
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
