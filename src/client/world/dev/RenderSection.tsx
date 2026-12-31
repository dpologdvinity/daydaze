// The dev panel's render controls: performance sparkline and memory deltas,
// top triangle offenders, exposure, DPR override, tone mapping, background
// color, FOV, step-frame when paused, fog, shadow map controls, and lights.
// Edits only touch the running scene and are lost on a room change or reload.
// Exposure and tone mapping change the renderer's own settings, so they show
// only where the scene is drawn without the post stack's tone-mapping pass.
// Development only.
// cspell:ignore sparkline Reinhard Cineon
import { useState } from "react";
import * as THREE from "three";
import { DEFAULT_EXPOSURE } from "../exposure.ts";
import { renderStats } from "../fps.ts";
import { sampleStats } from "./format.ts";
import { topTriangleOffenders, type TriangleOffender } from "./sceneUtil.ts";
import { actions, canvas, patch, useDev } from "./store.ts";
import { Section, SliderRow } from "./widgets.tsx";

/** Per-scene fog stashed by the off switch, restored when turned back on. */
const stashedFog = new WeakMap<THREE.Scene, THREE.Scene["fog"]>();

/** The renderer tone mappings offered (the composer's own pass is separate). */
const TONE_MAPPINGS: readonly { label: string; value: THREE.ToneMapping }[] = [
  { label: "ACESFilmic", value: THREE.ACESFilmicToneMapping },
  { label: "AgX", value: THREE.AgXToneMapping },
  { label: "Reinhard", value: THREE.ReinhardToneMapping },
  { label: "Cineon", value: THREE.CineonToneMapping },
  { label: "Linear", value: THREE.LinearToneMapping },
  { label: "None", value: THREE.NoToneMapping },
];

/** The light types that can cast shadows. */
type ShadowLight = THREE.DirectionalLight | THREE.PointLight | THREE.SpotLight;

/** Type guard for a shadow-capable light. */
function isShadowLight(o: THREE.Object3D): o is ShadowLight {
  return (
    o instanceof THREE.DirectionalLight ||
    o instanceof THREE.PointLight ||
    o instanceof THREE.SpotLight
  );
}

/** Signed difference from the baseline ("+3", "-1", "0"), or an em dash before a baseline exists. */
function formatDelta(current: number, baseline: number | null): string {
  if (baseline === null) return "—";
  const diff = current - baseline;
  if (diff === 0) return "0";
  return diff > 0 ? `+${diff}` : String(diff);
}

/** A small line chart of recent samples scaled between their min and max (260 wide viewBox). */
function Sparkline({
  samples,
  color,
  height = 38,
}: {
  samples: readonly number[];
  color: string;
  height?: number;
}) {
  const width = 260;
  if (samples.length === 0) {
    return (
      <div className="dp-sparkline-empty dp-muted">Collecting samples…</div>
    );
  }
  const { min, max } = sampleStats(samples);
  const span = Math.max(max - min, 1e-6);
  const padY = 3;
  const innerH = height - padY * 2;
  const points = samples
    .map((v, i) => {
      const x =
        samples.length === 1 ? width / 2 : (i / (samples.length - 1)) * width;
      const y = padY + innerH - ((v - min) / span) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      className="dp-sparkline"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={points}
      />
    </svg>
  );
}

/** Toggle, color and intensity (0 to the larger of 10 and twice the current) of one light. */
function LightRow({ light }: { light: THREE.Light }) {
  const name = light.name || light.type;
  return (
    <div className="dp-light-row">
      <label className="dp-light-name" title={name}>
        <input
          type="checkbox"
          checked={light.visible}
          onChange={(e) => {
            light.visible = e.target.checked;
            patch({});
          }}
        />
        <span>{name}</span>
      </label>
      <input
        type="color"
        className="dp-color"
        aria-label={`${name} color`}
        value={`#${light.color.getHexString()}`}
        onChange={(e) => {
          light.color.set(e.target.value);
          patch({});
        }}
      />
      <input
        type="range"
        className="dp-range"
        aria-label={`${name} intensity`}
        min={0}
        max={Math.max(10, light.intensity * 2)}
        step={0.1}
        value={light.intensity}
        onChange={(e) => {
          light.intensity = Number(e.target.value);
          patch({});
        }}
      />
      <span className="dp-mono" style={{ textAlign: "right", fontSize: 10.5 }}>
        {light.intensity.toFixed(1)}
      </span>
    </div>
  );
}

/** A shadow caster's on/off and, when on, its bias and normal bias. Each edit asks the renderer to redraw shadows. */
function ShadowLightCard({
  light,
  gl,
}: {
  light: ShadowLight;
  gl: THREE.WebGLRenderer;
}) {
  const name = light.name || light.type;
  return (
    <div className="dp-card">
      <div className="dp-row" style={{ justifyContent: "space-between" }}>
        <label className="dp-light-name" title={name}>
          <input
            type="checkbox"
            checked={light.castShadow}
            onChange={(e) => {
              light.castShadow = e.target.checked;
              gl.shadowMap.needsUpdate = true;
              patch({});
            }}
          />
          <span>{name}</span>
        </label>
        <span className="dp-muted" style={{ fontSize: 10 }}>
          {light.castShadow ? "casts shadow" : "no shadow"}
        </span>
      </div>
      {light.castShadow && (
        <>
          <SliderRow
            label="Bias"
            min={-0.01}
            max={0.01}
            step={0.0001}
            value={light.shadow.bias}
            display={light.shadow.bias.toFixed(4)}
            onChange={(v) => {
              light.shadow.bias = v;
              gl.shadowMap.needsUpdate = true;
              patch({});
            }}
          />
          <SliderRow
            label="Normal"
            min={0}
            max={0.2}
            step={0.001}
            value={light.shadow.normalBias}
            display={light.shadow.normalBias.toFixed(3)}
            onChange={(v) => {
              light.shadow.normalBias = v;
              gl.shadowMap.needsUpdate = true;
              patch({});
            }}
          />
        </>
      )}
    </div>
  );
}

/**
 * The Render tab: performance and memory readouts, then exposure, DPR, tone
 * map, background, FOV, fog, shadows and lights. Reads the live scene, so it
 * re-renders on each stats tick; renders nothing until the scene is registered.
 */
export function RenderSection() {
  // re-reads the live values on every stats tick
  const {
    freeCam,
    paused,
    geometries,
    textures,
    programs,
    geoBaseline,
    texBaseline,
    fpsHistory,
    msHistory,
    dprOverride,
  } = useDev();
  // While the post stack is mounted its own ToneMapping pass does the tone
  // mapping, so the renderer's exposure and operator are ignored (#1818).
  const { active } = renderStats.use();
  const postOn = !!active && (active.post || active.ao || active.natural);
  const [lightFilter, setLightFilter] = useState("");
  const [metric, setMetric] = useState<"fps" | "ms">("fps");
  const [offendersOpen, setOffendersOpen] = useState(false);
  const [offenders, setOffenders] = useState<readonly TriangleOffender[]>([]);
  // the live scene, renderer and camera, registered by DevProbe
  const { scene, gl } = canvas;
  const camera = canvas.camera();
  if (!scene || !gl) return null;

  const lights: THREE.Light[] = [];
  const shadowLights: ShadowLight[] = [];
  scene.traverse((o) => {
    if (o instanceof THREE.Light) lights.push(o);
    if (isShadowLight(o)) shadowLights.push(o);
  });
  const q = lightFilter.trim().toLowerCase();
  const visibleLights = q
    ? lights.filter((l) => `${l.name} ${l.type}`.toLowerCase().includes(q))
    : lights;

  const fog = scene.fog;
  const fogOn = fog !== null;
  const savedFog = stashedFog.get(scene) ?? null;

  const fpsStats = sampleStats(fpsHistory);
  const msStats = sampleStats(msHistory);
  const activeSamples = metric === "fps" ? fpsHistory : msHistory;
  const activeStats = metric === "fps" ? fpsStats : msStats;
  const activeColor = metric === "fps" ? "var(--dp-good)" : "var(--dp-accent)";
  const currentDpr = dprOverride ?? gl.getPixelRatio();

  const refreshOffenders = () => {
    setOffenders(topTriangleOffenders(scene, 10));
  };

  return (
    <>
      <Section
        title="Performance & Memory"
        right={
          <div className="dp-row" style={{ gap: 4 }}>
            <button
              type="button"
              className="dp-btn dp-btn-sm"
              data-active={metric === "fps"}
              onClick={() => setMetric("fps")}
            >
              FPS
            </button>
            <button
              type="button"
              className="dp-btn dp-btn-sm"
              data-active={metric === "ms"}
              onClick={() => setMetric("ms")}
            >
              ms
            </button>
          </div>
        }
      >
        <div className="dp-sparkline-box">
          <Sparkline samples={activeSamples} color={activeColor} />
          <div className="dp-meta-line" style={{ marginTop: 4 }}>
            <span>
              {metric.toUpperCase()} min{" "}
              {metric === "fps"
                ? Math.round(activeStats.min)
                : activeStats.min.toFixed(1)}
            </span>
            <span>
              avg{" "}
              {metric === "fps"
                ? Math.round(activeStats.avg)
                : activeStats.avg.toFixed(1)}
            </span>
            <span>
              max{" "}
              {metric === "fps"
                ? Math.round(activeStats.max)
                : activeStats.max.toFixed(1)}
            </span>
          </div>
        </div>
        <div className="dp-mem-grid">
          <div className="dp-stat">
            <span className="dp-stat-label">Programs</span>
            <span className="dp-stat-value">{programs}</span>
          </div>
          <div className="dp-stat">
            <span className="dp-stat-label">Geos (Δ)</span>
            <span className="dp-stat-value">
              {geometries}{" "}
              <span className="dp-muted">
                ({formatDelta(geometries, geoBaseline)})
              </span>
            </span>
          </div>
          <div className="dp-stat">
            <span className="dp-stat-label">Tex (Δ)</span>
            <span className="dp-stat-value">
              {textures}{" "}
              <span className="dp-muted">
                ({formatDelta(textures, texBaseline)})
              </span>
            </span>
          </div>
        </div>
        <div className="dp-row" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              const next = !offendersOpen;
              setOffendersOpen(next);
              if (next) refreshOffenders();
            }}
          >
            {offendersOpen ? "▾ Hide top 10 offenders" : "▸ Top 10 offenders"}
          </button>
          <div className="dp-row" style={{ gap: 4 }}>
            {offendersOpen && (
              <button
                type="button"
                className="dp-btn dp-btn-sm"
                onClick={refreshOffenders}
              >
                Refresh
              </button>
            )}
            <button
              type="button"
              className="dp-btn dp-btn-sm"
              onClick={() => actions.resetMemoryBaseline?.()}
            >
              Reset baseline
            </button>
          </div>
        </div>
        {offendersOpen && (
          <div className="dp-offenders">
            {offenders.length === 0 ? (
              <div className="dp-muted" style={{ fontSize: 11 }}>
                No visible mesh triangles.
              </div>
            ) : (
              <table className="dp-table">
                <thead>
                  <tr>
                    <th>Mesh</th>
                    <th className="dp-num">×</th>
                    <th className="dp-num">Tris</th>
                    <th className="dp-num">%</th>
                  </tr>
                </thead>
                <tbody>
                  {offenders.map((o) => (
                    <tr
                      key={o.object.uuid}
                      title={o.path}
                      onClick={() =>
                        patch({
                          selection: { object: o.object, instanceId: null },
                        })
                      }
                    >
                      <td className="dp-offender-name">{o.name}</td>
                      <td className="dp-num dp-mono">{o.instances}</td>
                      <td className="dp-num dp-mono">
                        {o.triangles.toLocaleString()}
                      </td>
                      <td className="dp-num dp-mono">
                        {(o.share * 100).toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Section>

      <Section
        title="Rendering"
        right={
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            disabled={postOn}
            onClick={() => {
              gl.toneMappingExposure = DEFAULT_EXPOSURE;
              patch({});
            }}
          >
            Reset exposure
          </button>
        }
      >
        <SliderRow
          label="Exposure"
          min={0}
          max={3}
          step={0.05}
          value={gl.toneMappingExposure}
          disabled={postOn}
          onChange={(v) => {
            gl.toneMappingExposure = v;
            patch({});
          }}
        />
        {postOn && (
          <div className="dp-muted" style={{ fontSize: 10.5 }}>
            Exposure and tone map are ignored while the post stack is on (its
            own ToneMapping pass runs). Switch off post effects, ambient
            occlusion and the natural look in Graphics to use them.
          </div>
        )}
        <div
          className="dp-row"
          style={{ flexWrap: "nowrap", alignItems: "center" }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <SliderRow
              label="DPR"
              min={0.5}
              max={2}
              step={0.1}
              value={Math.min(2, Math.max(0.5, currentDpr))}
              display={currentDpr.toFixed(1)}
              onChange={(v) => patch({ dprOverride: v })}
            />
          </div>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            disabled={dprOverride === null}
            onClick={() => patch({ dprOverride: null })}
          >
            Reset
          </button>
        </div>
        <label className="dp-slider-row">
          <span className="dp-label">Tone map</span>
          <select
            className="dp-select"
            aria-label="Tone mapping"
            disabled={postOn}
            style={{ gridColumn: "2 / 4" }}
            value={gl.toneMapping}
            onChange={(e) => {
              const selected = TONE_MAPPINGS.find(
                (t) => t.value === Number(e.target.value),
              );
              if (!selected) return;
              gl.toneMapping = selected.value;
              patch({});
            }}
          >
            {TONE_MAPPINGS.map((t) => (
              <option key={t.label} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        {scene.background instanceof THREE.Color && (
          <label className="dp-slider-row">
            <span className="dp-label">Bg color</span>
            <div className="dp-row" style={{ gridColumn: "2 / 4", gap: 6 }}>
              <input
                type="color"
                className="dp-color"
                aria-label="Background color"
                value={`#${scene.background.getHexString()}`}
                onChange={(e) => {
                  if (scene.background instanceof THREE.Color) {
                    scene.background.set(e.target.value);
                    patch({});
                  }
                }}
              />
              <span className="dp-mono dp-muted" style={{ fontSize: 10.5 }}>
                #{scene.background.getHexString()}
              </span>
            </div>
          </label>
        )}
        {camera instanceof THREE.PerspectiveCamera && (
          <div className="dp-field">
            <SliderRow
              label="FOV"
              min={10}
              max={120}
              step={1}
              value={camera.fov}
              display={`${camera.fov.toFixed(0)}°`}
              onChange={(v) => {
                camera.fov = v;
                camera.updateProjectionMatrix();
                patch({});
              }}
            />
            {!freeCam && (
              <span className="dp-muted" style={{ fontSize: 10.5 }}>
                Game camera controls FOV unless Free cam is on.
              </span>
            )}
          </div>
        )}
        {paused && (
          <div className="dp-row">
            <button
              type="button"
              className="dp-btn dp-btn-accent"
              onClick={() => actions.stepFrame?.()}
            >
              Step 1 frame
            </button>
          </div>
        )}
      </Section>

      <Section
        title="Fog"
        right={
          <label className="dp-chip" data-checked={fogOn}>
            <input
              type="checkbox"
              checked={fogOn}
              disabled={!fogOn && savedFog === null}
              onChange={(e) => {
                if (e.target.checked) {
                  scene.fog = stashedFog.get(scene) ?? null;
                  stashedFog.delete(scene);
                } else {
                  stashedFog.set(scene, scene.fog);
                  scene.fog = null;
                }
                patch({});
              }}
            />
            <span>{fogOn ? "On" : "Off"}</span>
          </label>
        }
      >
        {!fog && (
          <div className="dp-muted" style={{ fontSize: 11 }}>
            {savedFog
              ? "Fog disabled. Toggle On to restore."
              : "No fog in this scene."}
          </div>
        )}
        {fog && (
          <>
            <label className="dp-slider-row">
              <span className="dp-label">Color</span>
              <div className="dp-row" style={{ gridColumn: "2 / 4", gap: 6 }}>
                <input
                  type="color"
                  className="dp-color"
                  aria-label="Fog color"
                  value={`#${fog.color.getHexString()}`}
                  onChange={(e) => {
                    fog.color.set(e.target.value);
                    patch({});
                  }}
                />
                <span className="dp-mono dp-muted" style={{ fontSize: 10.5 }}>
                  #{fog.color.getHexString()}
                </span>
              </div>
            </label>
            {fog instanceof THREE.Fog && (
              <>
                <SliderRow
                  label="Near"
                  min={0}
                  max={Math.max(100, fog.far, fog.near * 2)}
                  step={1}
                  value={fog.near}
                  display={fog.near.toFixed(0)}
                  onChange={(v) => {
                    fog.near = v;
                    patch({});
                  }}
                />
                <SliderRow
                  label="Far"
                  min={1}
                  max={Math.max(250, fog.far * 2)}
                  step={1}
                  value={fog.far}
                  display={fog.far.toFixed(0)}
                  onChange={(v) => {
                    fog.far = v;
                    patch({});
                  }}
                />
              </>
            )}
            {fog instanceof THREE.FogExp2 && (
              <SliderRow
                label="Density"
                min={0}
                max={Math.max(0.1, fog.density * 2)}
                step={0.001}
                value={fog.density}
                display={fog.density.toFixed(4)}
                onChange={(v) => {
                  fog.density = v;
                  patch({});
                }}
              />
            )}
          </>
        )}
      </Section>

      <Section
        title="Shadows"
        right={
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              gl.shadowMap.needsUpdate = true;
              patch({});
            }}
          >
            Update shadows
          </button>
        }
      >
        <div className="dp-row">
          <label className="dp-chip" data-checked={gl.shadowMap.enabled}>
            <input
              type="checkbox"
              checked={gl.shadowMap.enabled}
              onChange={(e) => {
                gl.shadowMap.enabled = e.target.checked;
                gl.shadowMap.needsUpdate = true;
                patch({});
              }}
            />
            <span>Enabled</span>
          </label>
          <label className="dp-chip" data-checked={gl.shadowMap.autoUpdate}>
            <input
              type="checkbox"
              checked={gl.shadowMap.autoUpdate}
              onChange={(e) => {
                gl.shadowMap.autoUpdate = e.target.checked;
                patch({});
              }}
            />
            <span>Auto update</span>
          </label>
        </div>
        {shadowLights.length === 0 ? (
          <div className="dp-muted" style={{ fontSize: 11 }}>
            No shadow-capable lights in scene.
          </div>
        ) : (
          <div className="dp-light-list">
            {shadowLights.map((l) => (
              <ShadowLightCard key={l.uuid} light={l} gl={gl} />
            ))}
          </div>
        )}
      </Section>

      <Section title="Lights" count={lights.length}>
        {lights.length > 6 && (
          <input
            type="search"
            className="dp-input"
            aria-label="Filter lights"
            placeholder="Filter lights…"
            value={lightFilter}
            onChange={(e) => setLightFilter(e.target.value)}
          />
        )}
        <div className="dp-light-list">
          {visibleLights.map((l) => (
            <LightRow key={l.uuid} light={l} />
          ))}
          {visibleLights.length === 0 && (
            <div className="dp-muted" style={{ fontSize: 11 }}>
              No matching lights.
            </div>
          )}
        </div>
      </Section>
    </>
  );
}
