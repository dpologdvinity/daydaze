// The dev panel's inspector: what shift+click (or the scene tree) selected,
// with its transform, visibility and first material open for live edits.
// Edits only touch the running scene; "Copy JSX" hands a transform back for
// the source. Development only.
import * as THREE from "three";
import { objectPath } from "./sceneUtil.ts";
import { actions, patch, useDev, type Selection } from "./store.ts";
import {
  readTransform,
  transformJsx,
  writeTransform,
  type TransformPart,
} from "./transform.ts";
import { CopyButton, Section, SliderRow } from "./widgets.tsx";

const PARTS: readonly TransformPart[] = ["position", "rotation", "scale"];
const AXES = [0, 1, 2] as const;
const AXIS_LABELS = ["X", "Y", "Z"] as const;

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

function MaterialFields({ material }: { material: THREE.Material }) {
  return (
    <div className="dp-card">
      <div className="dp-row" style={{ justifyContent: "space-between" }}>
        <span style={{ fontWeight: 600 }}>
          {material.type}
          {material.name ? ` “${material.name}”` : ""}
        </span>
        <span className="dp-muted" style={{ fontSize: 10 }}>
          Shared material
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
    </div>
  );
}

function SelectionFields({ sel }: { sel: Selection }) {
  const t = readTransform(sel);
  const material = materialOf(sel.object);
  const path = objectPath(sel.object);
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
                    patch({});
                  }}
                />
              </label>
            ))}
          </div>
        ))}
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
            onClick={() => patch({ selection: null })}
          >
            Clear
          </button>
        </div>
      </div>
      {material && <MaterialFields material={material} />}
    </>
  );
}

export function Inspector() {
  const { selection } = useDev();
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
    </Section>
  );
}
