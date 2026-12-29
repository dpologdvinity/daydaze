// Development appearance workbench: edit the actual doll and save art settings.
// The whole lab screen, mounted by `main.tsx` (page: `index.html`). Layout: a
// header with undo and redo, category tabs, the 3D studio (`LabStage.tsx`) with
// its toolbars, an inspector for the chosen category and the selected piece
// (`LabControls.tsx`), and a footer for presets, export/import and "Save to
// code". All edits live in one `LabSession` (`session.ts`) with an undo
// history of up to 80 steps; the draft is autosaved to localStorage. "Save to
// code" posts the settings to the dev server's `/__character-lab/appearance`
// middleware (`scripts/appearance/appearance-lab-plugin.ts`), which rewrites
// `../appearance.json`. Full guide: `docs/guides/character-lab.md`.
import { useCallback, useEffect, useRef, useState } from "react";
import savedAppearance from "../appearance.json?raw";
import {
  BODY_LABELS,
  BODY_TRAITS,
  clampTrait,
} from "../../../game/avatar/body.ts";
import {
  BODIES,
  bodyOf,
  FACE_SLIDERS,
  FIGURES,
  CLOSET_HAIR_STYLES,
  HAIR_STYLES,
  OUTFITS,
  SHOES,
  SKINS,
  encodeFace,
  faceOf,
  validateLook,
} from "../../../game/avatar/look.ts";
import {
  garmentsIn,
  SLOTS,
  encodeWear,
  putOn,
  takeOff,
  wearOf,
} from "../../../game/avatar/wardrobe.ts";
import {
  JEWELRY,
  JEWELRY_SLOTS,
  METALS,
  STONES,
  encodeJewelry,
  jewelryOf,
  piecesFor,
} from "../../../game/avatar/jewelry.ts";
import {
  parseAppearance,
  defaultPartEdit,
  EMPTY_APPEARANCE,
  isRecord,
  SPLIT_MODES,
  type PartEdit,
  type SplitMode,
  type Triple,
} from "../appearanceSettings.ts";
import type { AppearancePart } from "../appearanceEdits.ts";
import {
  disposeImported,
  loadLocalGlb,
  type ImportedGlb,
} from "./importGlb.ts";
import {
  cleanSession,
  newSession,
  sourceSettingsFor,
  switchBuild,
  type LabSession,
} from "./session.ts";
import {
  NumberControl,
  PartControls,
  Section,
  SelectControl,
  VectorControl,
} from "./LabControls.tsx";
import { LabStage, type GizmoMode, type View } from "./LabStage.tsx";
import { isViewMode, VIEW_MODES, type ViewMode } from "./viewTools.ts";
import "./lab.css";

// The committed baseline every "reset" returns to.
const INITIAL = newSession(
  parseAppearance(savedAppearance) ?? EMPTY_APPEARANCE,
);
/** localStorage keys: saved presets (at most 30 sessions by name) and the autosaved draft. */
const PRESETS_KEY = "daydaze:character-lab:presets:v1";
const DRAFT_KEY = "daydaze:character-lab:draft:v1";
/** The "Extra body proportions" sliders: each scales its Mixamo bones (names without the `mixamorig` prefix) together. */
const BONE_GROUPS = [
  { label: "Head size", bones: ["Head"] },
  { label: "Neck size", bones: ["Neck"] },
  { label: "Shoulders", bones: ["LeftShoulder", "RightShoulder"] },
  { label: "Torso", bones: ["Spine", "Spine1", "Spine2"] },
  { label: "Upper arms", bones: ["LeftArm", "RightArm"] },
  { label: "Forearms", bones: ["LeftForeArm", "RightForeArm"] },
  { label: "Hands", bones: ["LeftHand", "RightHand"] },
  { label: "Thighs", bones: ["LeftUpLeg", "RightUpLeg"] },
  { label: "Lower legs", bones: ["LeftLeg", "RightLeg"] },
  { label: "Feet", bones: ["LeftFoot", "RightFoot"] },
];

/** The edit-key prefix each category's pieces start with (anything else is the body). */
const CATEGORY_PREFIX: Readonly<Record<string, string>> = {
  Hair: "hair:",
  Clothes: "clothes:",
  Jewelry: "jewelry:",
  "Imported GLB": "imported:",
};
function categoryPrefix(category: string): string {
  return CATEGORY_PREFIX[category] ?? "body:";
}

/** A readable name for an edit key such as "hair:bob", "jewelry:lobeL:hoop" or "clothes:top-x.glb". */
function pieceLabel(key: string): string {
  const [kind, id, piece] = key.split(":");
  if (kind === "hair")
    return HAIR_STYLES.find((h) => h.id === id)?.label ?? `Hair: ${id}`;
  if (kind === "jewelry")
    return `${JEWELRY_SLOTS.find((s) => s.id === id)?.label ?? "Jewelry"}: ${JEWELRY.find((j) => j.id === piece)?.label ?? piece ?? "set"}`;
  if (kind === "body") return "Body surface";
  return `${kind === "clothes" ? "Clothing" : kind === "shoes" ? "Shoes" : "Imported"}: ${(id ?? key).replace(/\.glb$/, "").replaceAll("-", " ")}`;
}

/** Saves `data` as a downloaded JSON file called `name`. */
function download(name: string, data: string) {
  const url = URL.createObjectURL(
    new Blob([data], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** The autosaved draft if it validates, else the committed baseline. */
function readDraft(): LabSession {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (cleanSession(JSON.parse(raw)) ?? INITIAL) : INITIAL;
  } catch {
    return INITIAL;
  }
}
/** The saved presets, each validated (bad entries and prototype-key names are dropped); empty on any storage or parse error. */
function readPresets(): Record<string, LabSession> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PRESETS_KEY) ?? "{}");
    if (!isRecord(raw)) return {};
    const result: Record<string, LabSession> = {};
    for (const [name, value] of Object.entries(raw)) {
      const session = cleanSession(value);
      if (session && !["__proto__", "constructor", "prototype"].includes(name))
        result[name] = session;
    }
    return result;
  } catch {
    return {};
  }
}

/** Talks to the dev server's source writer: reads `appearance.json` as last
 * saved (`source`), derives the settings a save would write (`gameSettings`)
 * and posts them with the revision they were based on (so a concurrent change
 * is refused). Reports problems through `setNote`. */
function useAppearanceSource(
  session: LabSession,
  setNote: (message: string) => void,
) {
  const [source, setSource] = useState<string | null>(null);
  // counts reads and writes so an older read cannot overwrite a newer source
  const sourceRequest = useRef(0);
  const [saving, setSaving] = useState(false);

  const reloadSource = useCallback(async () => {
    const request = ++sourceRequest.current;
    try {
      const response = await fetch("/__character-lab/appearance");
      const data: unknown = await response.json();
      if (!response.ok || !isRecord(data) || typeof data.source !== "string")
        throw new Error(
          "The source writer is only available on the development server.",
        );
      if (request === sourceRequest.current) setSource(data.source);
    } catch (error) {
      setNote(
        error instanceof Error ? error.message : "Could not read source.",
      );
    }
  }, [setNote]);
  useEffect(() => {
    void reloadSource();
  }, [reloadSource]);

  const gameSettings = sourceSettingsFor(session, source);
  const saveCode = async () => {
    if (source === null) return;
    ++sourceRequest.current;
    setSaving(true);
    try {
      const response = await fetch("/__character-lab/appearance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ previous: source, settings: gameSettings }),
      });
      const data: unknown = await response.json();
      if (!response.ok || !isRecord(data) || typeof data.source !== "string")
        throw new Error(
          isRecord(data) && typeof data.error === "string"
            ? data.error
            : "Could not save appearance code.",
        );
      setSource(data.source);
      setNote(
        "Saved src/client/avatar/appearance.json. Game avatars now use these asset edits and proportion baselines. Imported GLBs remain local; export their settings.",
      );
    } catch (error) {
      setNote(
        error instanceof Error
          ? error.message
          : "Save failed; export settings to keep your work.",
      );
    } finally {
      setSaving(false);
    }
  };
  return { source, gameSettings, reloadSource, saveCode, saving };
}

/** The save row: "Save to code" (needs the dev server's writer), a preview of
 * the generated JSON, a reload, and the reset to committed defaults. */
function AppearanceSourceActions({
  gameSettings,
  sourceAvailable,
  saving,
  saveCode,
  reloadSource,
  reset,
}: {
  gameSettings: ReturnType<typeof sourceSettingsFor>;
  sourceAvailable: boolean;
  saving: boolean;
  saveCode: () => Promise<void>;
  reloadSource: () => Promise<void>;
  reset: () => void;
}) {
  const [sourceOpen, setSourceOpen] = useState(false);
  return (
    <>
      <div className="lab-save-row">
        <button
          className="lab-primary"
          disabled={saving || !sourceAvailable}
          onClick={() => void saveCode()}
        >
          {saving ? "Saving…" : "Save to code"}
        </button>
        <button onClick={() => setSourceOpen(!sourceOpen)}>
          Review generated source
        </button>
        <button disabled={saving} onClick={() => void reloadSource()}>
          Reload source revision
        </button>
        <button onClick={reset}>Reset lab to committed defaults</button>
      </div>
      <p className="lab-hint">
        Writes only <code>src/client/avatar/appearance.json</code>. Saves
        fitting, material and bone edits for matching game assets. Current body
        and face proportions become art baselines. Wardrobe choices stay in lab
        presets. Imported GLBs and their edits are included in exports, not
        added to the game.
      </p>
      {sourceOpen && (
        <pre aria-label="Generated appearance source">
          {JSON.stringify(gameSettings, null, 2)}
        </pre>
      )}
    </>
  );
}

/** The lab screen. */
export function CharacterLab() {
  // undo history: `present` is the session on screen (the lab keeps the last 80 `past` steps)
  const [history, setHistory] = useState<{
    past: LabSession[];
    present: LabSession;
    future: LabSession[];
  }>(() => ({ past: [], present: readDraft(), future: [] }));
  const session = history.present;
  const [category, setCategory] = useState("Character");
  const [parts, setParts] = useState<AppearancePart[]>([]);
  const [selected, setSelected] = useState("");
  const [bones, setBones] = useState<string[]>([]);
  const [bone, setBone] = useState("mixamorigHead");
  const [imported, setImported] = useState<ImportedGlb | null>(null);
  // the imported model for cleanup on unmount, and a counter so a slow or
  // superseded import (or one cancelled by removal) is thrown away
  const importedRef = useRef<ImportedGlb | null>(null);
  const generation = useRef(0);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState(
    "Ready. Choose a piece or drop a GLB into the studio.",
  );
  const [view, setView] = useState<View>({
    angle: "front",
    framing: "body",
    revision: 0,
  });
  const [motion, setMotion] = useState<"still" | "idle" | "walk" | "dance">(
    "still",
  );
  const [background, setBackground] = useState("#242530");
  const [light, setLight] = useState(1);
  const [gizmo, setGizmo] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("shaded");
  const [isolate, setIsolate] = useState(false);
  const [turntable, setTurntable] = useState(false);
  const capture = useRef<(() => string) | null>(null);
  const [mode, setMode] = useState<GizmoMode>("translate");
  const [compare, setCompare] = useState(false);
  const [bare, setBare] = useState(false);
  const [presets, setPresets] = useState(readPresets);
  const [presetName, setPresetName] = useState("");
  const { source, gameSettings, reloadSource, saveCode, saving } =
    useAppearanceSource(session, setNote);
  const upload = useRef<HTMLInputElement>(null);
  const jsonUpload = useRef<HTMLInputElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [help, setHelp] = useState(false);

  /** Makes `next` the session (pushing the old one on the undo stack); ignored when nothing changed. */
  const change = useCallback(
    (next: LabSession) =>
      setHistory((h) =>
        JSON.stringify(h.present) === JSON.stringify(next)
          ? h
          : {
              past: [...h.past.slice(-79), h.present],
              present: next,
              future: [],
            },
      ),
    [],
  );
  const undo = () =>
    setHistory((h) => {
      const previous = h.past.at(-1);
      return previous
        ? {
            past: h.past.slice(0, -1),
            present: previous,
            future: [h.present, ...h.future],
          }
        : h;
    });
  const redo = () =>
    setHistory((h) => {
      const next = h.future[0];
      return next
        ? {
            past: [...h.past, h.present],
            present: next,
            future: h.future.slice(1),
          }
        : h;
    });
  /** Edits the look; an edit that fails validation is ignored. */
  const setLook = (patch: Partial<LabSession["look"]>) => {
    const look = { ...session.look, ...patch };
    if (validateLook(look)) change({ ...session, look });
  };
  const edit = session.appearance.parts[selected] ?? defaultPartEdit();
  const updateEdit = (next: PartEdit) => {
    if (selected)
      change({
        ...session,
        appearance: {
          ...session.appearance,
          parts: { ...session.appearance.parts, [selected]: next },
        },
      });
  };
  // Merges the doll's reported parts with the imported model's (each reports its own) and keeps the old array if nothing changed.
  const onParts = useCallback(
    (next: AppearancePart[]) =>
      setParts((old) => {
        const importedParts = old.filter((p) => p.key.startsWith("imported:"));
        const gameParts = old.filter((p) => !p.key.startsWith("imported:"));
        const merged = next.some((p) => p.key.startsWith("imported:"))
          ? [...gameParts, ...next]
          : [...next, ...importedParts];
        return JSON.stringify(merged) === JSON.stringify(old) ? old : merged;
      }),
    [],
  );
  const onBones = useCallback((names: string[]) => setBones(names), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(session));
      } catch {
        setNote(
          "Your preview is working, but browser storage is full or blocked. Export settings to keep it.",
        );
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [session]);
  useEffect(
    () => () => {
      generation.current++;
      if (importedRef.current) disposeImported(importedRef.current.scene);
    },
    [],
  );
  /** Loads a dropped or chosen GLB, replacing any earlier import; stale loads are disposed. */
  const importFile = async (file: File) => {
    const request = ++generation.current;
    setLoading(true);
    setNote(`Loading ${file.name}…`);
    try {
      const asset = await loadLocalGlb(file);
      if (request !== generation.current) {
        disposeImported(asset.scene);
        return;
      }
      replaceImport(asset);
      setSelected(asset.key);
      setCategory("Imported GLB");
      setNote(
        `${asset.name}: ${Math.round(asset.triangles).toLocaleString()} triangles. Auto-fitted to 35 cm wide. Adjust placement and size below.`,
      );
    } catch (error) {
      if (request === generation.current)
        setNote(
          error instanceof Error
            ? error.message
            : "Could not load this GLB. Try a self-contained, uncompressed GLB.",
        );
    } finally {
      if (request === generation.current) setLoading(false);
    }
  };
  /** Swaps the imported model (null removes it) and clears its parts; the old scene is freed on the next tick. */
  function replaceImport(asset: ImportedGlb | null) {
    const old = importedRef.current;
    importedRef.current = asset;
    setImported(asset);
    // Defer disposal until the previous primitive and its edit clones unmount.
    if (old) window.setTimeout(() => disposeImported(old.scene), 0);
    setParts((previous) =>
      previous.filter((part) => !part.key.startsWith("imported:")),
    );
  }
  const removeImport = () => {
    generation.current++;
    setLoading(false);
    replaceImport(null);
    setSelected("");
    setNote(
      "Imported model removed. Its settings remain in your draft/export.",
    );
  };
  /** Switches category and selects its first piece, if any. */
  const chooseCategory = (value: string) => {
    setCategory(value);
    const prefix = categoryPrefix(value);
    setSelected(parts.find((p) => p.key.startsWith(prefix))?.key ?? "");
  };
  /** Selects a piece (from the list or a click in the studio) and shows its category. */
  function selectPart(key: string) {
    setSelected(key);
    setCategory(
      key.startsWith("hair:")
        ? "Hair"
        : key.startsWith("clothes:") || key.startsWith("shoes:")
          ? "Clothes"
          : key.startsWith("jewelry:")
            ? "Jewelry"
            : key.startsWith("imported:")
              ? "Imported GLB"
              : "Character",
    );
  }
  /** Stores the current session as a named preset (30 at most; GLB files are not stored). */
  const savePreset = () => {
    const name = presetName.trim();
    if (!name || ["__proto__", "constructor", "prototype"].includes(name)) {
      setNote("Enter a preset name.");
      return;
    }
    const stored = readPresets();
    if (!Object.hasOwn(stored, name) && Object.keys(stored).length >= 30) {
      setNote("The lab holds 30 presets. Delete one first.");
      return;
    }
    const next = { ...stored, [name]: session };
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
      setPresets(next);
      setNote(
        `Saved preset “${name}”. GLB files themselves are not stored; drop the same file again after reload.`,
      );
    } catch {
      setNote("Preset could not be saved. Export settings instead.");
    }
  };
  const selectedPart = parts.find(
    (p) => p.key === selected || p.meshes.some((m) => m.key === selected),
  );
  const selectedMesh = selectedPart?.meshes.find((m) => m.key === selected);
  /** Asks to split a mesh into pieces (or merges it back with null). */
  const setSplit = (meshKey: string, mode: SplitMode | null) => {
    const splits = { ...session.appearance.splits };
    if (mode) splits[meshKey] = mode;
    else delete splits[meshKey];
    change({ ...session, appearance: { ...session.appearance, splits } });
    setNote(
      mode
        ? "Split. Choose a piece under “Whole piece or individual mesh”. A mesh that is one connected piece, has several materials, or has no skin for body regions cannot be split; clear the request then."
        : "Merged the pieces back.",
    );
  };
  const prefix = categoryPrefix(category);
  const shown = parts.filter(
    (p) =>
      p.key.startsWith(prefix) ||
      (category === "Clothes" && p.key.startsWith("shoes:")),
  );
  const face = faceOf(session.look);
  const build = bodyOf(session.look);
  const boneKey = `${build}/${bone}`;
  const boneScale = session.appearance.bones[boneKey] ?? [1, 1, 1];

  return (
    <main className="character-lab">
      <header className="lab-header">
        <div>
          <span className="lab-eyebrow">DAYDAZE · DEVELOPMENT STUDIO</span>
          <h1>Character Lab</h1>
        </div>
        <div className="lab-actions">
          <button disabled={!history.past.length} onClick={undo}>
            Undo
          </button>
          <button disabled={!history.future.length} onClick={redo}>
            Redo
          </button>
          <button onClick={() => setHelp(!help)}>How to use</button>
          <a href="/" target="_blank" rel="noreferrer">
            Open game
          </a>
        </div>
      </header>
      <nav className="lab-tabs" aria-label="Editor categories">
        {["Character", "Hair", "Clothes", "Jewelry", "Imported GLB"].map(
          (name) => (
            <button
              key={name}
              aria-pressed={category === name}
              onClick={() => chooseCategory(name)}
            >
              {name}
            </button>
          ),
        )}
      </nav>
      {help && (
        <aside className="lab-help">
          <h2>A small character editor</h2>
          <ol>
            <li>
              Choose a category, then a worn piece or individual mesh. Click a
              piece in the studio to select it.
            </li>
            <li>
              Use Move, Rotate and Size, or enable the on-screen handles. Drag a
              handle and release to apply the fit. Orbit by dragging the
              background, scroll to zoom, right-drag to pan.
            </li>
            <li>
              Override color or material controls only when needed. Opacity
              fades a surface; transparency cutoff trims hair-card edges. Reset
              restores the original.
            </li>
            <li>
              Drop a self-contained .glb anywhere in the studio, or choose a
              file. It starts fitted to the head. Choose torso or floor for
              clothes and accessories. Fine fitting of individual meshes uses
              the model’s native units.
            </li>
            <li>
              Try Still, Walk and Dance to check clipping. Imported models
              follow one attachment point; this does not retarget a foreign
              skeleton or make rigid clothing deform.
            </li>
            <li>
              Save a preset or export settings to keep experiments. Drop the
              same GLB filename again after reloading.
            </li>
            <li>
              Save to code writes existing asset edits and bone proportions to{" "}
              <code>src/client/avatar/appearance.json</code>. This affects
              matching game assets, and can be reviewed or undone in Git.
              Imported GLBs require the normal asset pipeline. Body and face
              proportions become art baselines; wardrobe choices stay in
              presets.
            </li>
          </ol>
          <p>
            Full guide: <code>docs/guides/character-lab.md</code>. This tool
            fits and shades existing models; it does not sculpt, paint textures
            or edit topology.
          </p>
        </aside>
      )}
      <div className="lab-workspace">
        <section className="lab-stage-column" aria-label="Character studio">
          <div className="lab-toolbar">
            <div>
              {(["front", "side", "back"] as const).map((angle) => (
                <button
                  key={angle}
                  aria-pressed={view.angle === angle}
                  onClick={() =>
                    setView({ ...view, angle, revision: view.revision + 1 })
                  }
                >
                  {angle}
                </button>
              ))}
              <button
                onClick={() =>
                  setView({
                    ...view,
                    framing: view.framing === "face" ? "body" : "face",
                    revision: view.revision + 1,
                  })
                }
              >
                {view.framing === "face" ? "Full body" : "Face close-up"}
              </button>
            </div>
            <SelectControl
              label="Motion"
              value={motion}
              options={[
                { id: "still", label: "Still" },
                { id: "idle", label: "Idle" },
                { id: "walk", label: "Walk" },
                { id: "dance", label: "Dance" },
              ]}
              onChange={(v) => {
                if (
                  v === "still" ||
                  v === "idle" ||
                  v === "walk" ||
                  v === "dance"
                )
                  setMotion(v);
              }}
            />
          </div>
          <div
            className="lab-canvas"
            ref={stage}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files[0];
              if (file) void importFile(file);
            }}
          >
            <LabStage
              session={session}
              imported={imported}
              selected={selected}
              mode={mode}
              gizmo={gizmo}
              viewMode={viewMode}
              isolate={isolate}
              turntable={turntable}
              capture={capture}
              motion={motion}
              view={view}
              background={background}
              light={light}
              compare={compare}
              bare={bare}
              onParts={onParts}
              onSelect={selectPart}
              onEdit={updateEdit}
              onBones={onBones}
            />
            <div className="lab-drop-hint">
              {loading
                ? "Loading GLB…"
                : "Drop a GLB here to fit it on the character"}
            </div>
          </div>
          <div className="lab-toolbar">
            <label>
              <input
                type="checkbox"
                checked={gizmo}
                onChange={(e) => setGizmo(e.target.checked)}
              />{" "}
              On-screen handles
            </label>
            <label>
              <input
                type="checkbox"
                checked={bare}
                onChange={(e) => setBare(e.target.checked)}
              />{" "}
              Hide clothes (bare body)
            </label>
            <SelectControl
              label="Handle mode"
              value={mode}
              options={[
                { id: "translate", label: "Move" },
                { id: "rotate", label: "Rotate" },
                { id: "scale", label: "Resize" },
              ]}
              onChange={(v) => {
                if (v === "translate" || v === "rotate" || v === "scale")
                  setMode(v);
              }}
            />
            <button aria-pressed={compare} onClick={() => setCompare(!compare)}>
              {compare ? "Return to edits" : "Compare original fit"}
            </button>
            <button
              onClick={() => {
                const canvas = stage.current?.querySelector("canvas");
                if (canvas) {
                  const a = document.createElement("a");
                  a.download = "daydaze-character-lab.png";
                  a.href = canvas.toDataURL("image/png");
                  a.click();
                }
              }}
            >
              Screenshot
            </button>
          </div>
          <div className="lab-toolbar">
            <SelectControl
              label="View"
              value={viewMode}
              options={VIEW_MODES}
              onChange={(v) => {
                if (isViewMode(v)) setViewMode(v);
              }}
            />
            <label>
              <input
                type="checkbox"
                checked={isolate}
                disabled={!selected}
                onChange={(e) => setIsolate(e.target.checked)}
              />{" "}
              Show only the selected piece
            </label>
            <label>
              <input
                type="checkbox"
                checked={turntable}
                onChange={(e) => setTurntable(e.target.checked)}
              />{" "}
              Turntable
            </label>
            <button
              onClick={() => {
                const url = capture.current?.();
                if (url) {
                  const a = document.createElement("a");
                  a.download = "daydaze-character-lab-transparent.png";
                  a.href = url;
                  a.click();
                }
              }}
            >
              Screenshot (transparent)
            </button>
          </div>
          <p role="status" className="lab-status">
            {note}
          </p>
          <Section title="Studio lighting & background">
            <label className="lab-color">
              Background
              <input
                aria-label="Studio background"
                type="color"
                value={background}
                onChange={(e) => setBackground(e.target.value)}
              />
            </label>
            <NumberControl
              label="Light intensity"
              value={light}
              min={0.1}
              max={3}
              onChange={setLight}
            />
          </Section>
        </section>
        <aside className="lab-inspector" aria-label="Appearance inspector">
          {category === "Character" && (
            <>
              <Section title="Build & body shape" open>
                <SelectControl
                  label="Build"
                  value={build}
                  options={BODIES}
                  onChange={(body) => {
                    if (body === "feminine" || body === "masculine")
                      change(switchBuild(session, body, source));
                  }}
                />
                <SelectControl
                  label="Figure"
                  value={face.figure}
                  options={FIGURES}
                  onChange={(figure) => {
                    const found = FIGURES.find((f) => f.id === figure);
                    if (found)
                      setLook({
                        face: encodeFace({ ...face, figure: found.id }),
                      });
                  }}
                />
                <SelectControl
                  label="Skin tone"
                  value={session.look.skin}
                  options={SKINS}
                  onChange={(skin) => {
                    const found = SKINS.find(({ id }) => id === skin);
                    if (found) setLook({ skin: found.id });
                  }}
                />
                {BODY_TRAITS.map((trait) => (
                  <NumberControl
                    key={trait}
                    label={BODY_LABELS[trait]}
                    value={session.body[trait]}
                    min={0}
                    max={100}
                    step={1}
                    onChange={(n) =>
                      change({
                        ...session,
                        body: { ...session.body, [trait]: clampTrait(n) },
                      })
                    }
                  />
                ))}
              </Section>
              <Section title="Extra body proportions">
                <p className="lab-hint">
                  Experimental bone scaling also affects attached clothes.
                  Larger changes can stretch joints; check the walk and dance
                  views.
                </p>
                {BONE_GROUPS.map((group) => (
                  <NumberControl
                    key={group.label}
                    label={group.label}
                    value={
                      session.appearance.bones[
                        `${build}/mixamorig${group.bones[0]}`
                      ]?.[0] ?? 1
                    }
                    min={0.5}
                    max={1.8}
                    onChange={(n) => {
                      const next = { ...session.appearance.bones };
                      for (const name of group.bones)
                        next[`${build}/mixamorig${name}`] = [n, n, n];
                      change({
                        ...session,
                        appearance: { ...session.appearance, bones: next },
                      });
                    }}
                  />
                ))}
                <SelectControl
                  label="Advanced: individual bone"
                  value={bone}
                  options={bones
                    .filter((n) => n.startsWith("mixamorig"))
                    .map((id) => ({ id, label: id.replace("mixamorig", "") }))}
                  onChange={setBone}
                />
                <VectorControl
                  label="Bone local size"
                  value={boneScale}
                  min={0.25}
                  max={3}
                  onChange={(scale: Triple) =>
                    change({
                      ...session,
                      appearance: {
                        ...session.appearance,
                        bones: {
                          ...session.appearance.bones,
                          [boneKey]: scale,
                        },
                      },
                    })
                  }
                />
                <button
                  onClick={() =>
                    change({
                      ...session,
                      appearance: { ...session.appearance, bones: {} },
                    })
                  }
                >
                  Reset all extra proportions
                </button>
              </Section>
              <Section title="Face proportions">
                {FACE_SLIDERS.map((slider) => (
                  <NumberControl
                    key={slider.id}
                    label={slider.label}
                    value={face[slider.id]}
                    min={-1}
                    max={1}
                    onChange={(n) =>
                      setLook({
                        face: encodeFace({
                          ...face,
                          [slider.id]: Math.round(n * 10) / 10,
                        }),
                      })
                    }
                  />
                ))}
              </Section>
            </>
          )}
          {category === "Hair" && (
            <Section title="Choose game hair" open>
              <SelectControl
                label="Hairstyle"
                value={session.look.hairStyle}
                options={CLOSET_HAIR_STYLES}
                onChange={(hairStyle) => {
                  const found = HAIR_STYLES.find((h) => h.id === hairStyle);
                  if (found) setLook({ hairStyle: found.id });
                }}
              />
              <label className="lab-color">
                Hair color
                <input
                  aria-label="Hair color"
                  type="color"
                  value={session.look.hairColor}
                  onChange={(e) => setLook({ hairColor: e.target.value })}
                />
              </label>
            </Section>
          )}
          {category === "Clothes" && (
            <Section title="Dress the character" open>
              <SelectControl
                label="Outfit base"
                value={session.look.outfit}
                options={OUTFITS}
                onChange={(id) => {
                  const found = OUTFITS.find((o) => o.id === id);
                  if (found) {
                    const { wear: _, ...look } = session.look;
                    change({ ...session, look: { ...look, outfit: found.id } });
                  }
                }}
              />
              {SLOTS.map((slot) => (
                <SelectControl
                  key={slot}
                  label={slot}
                  value={wearOf(session.look)[slot]?.id ?? "none"}
                  options={[{ id: "none", label: "None" }, ...garmentsIn(slot)]}
                  onChange={(id) => {
                    const wear = wearOf(session.look);
                    const next =
                      id === "none"
                        ? takeOff(wear, slot)
                        : putOn(wear, id, session.look.outfitColor);
                    setLook({ wear: encodeWear(next) });
                  }}
                />
              ))}
              <SelectControl
                label="Shoes"
                value={session.look.shoes ?? "outfit"}
                options={[{ id: "outfit", label: "Outfit default" }, ...SHOES]}
                onChange={(id) => {
                  if (id === "outfit") {
                    const { shoes: _shoes, ...look } = session.look;
                    change({ ...session, look });
                    return;
                  }
                  const found = SHOES.find((s) => s.id === id);
                  if (found) setLook({ shoes: found.id });
                }}
              />
            </Section>
          )}
          {category === "Jewelry" && (
            <Section title="Wear jewelry" open>
              {JEWELRY_SLOTS.map((slot) => {
                const jewelry = jewelryOf(session.look);
                const worn = jewelry[slot.id];
                return (
                  <fieldset key={slot.id}>
                    <legend>{slot.label}</legend>
                    <SelectControl
                      label={slot.label}
                      value={worn?.piece ?? "none"}
                      options={[
                        { id: "none", label: "None" },
                        ...piecesFor(slot.kind),
                      ]}
                      onChange={(id) => {
                        const piece = JEWELRY.find((j) => j.id === id);
                        setLook({
                          jewelry: encodeJewelry({
                            ...jewelry,
                            [slot.id]: piece
                              ? {
                                  piece: piece.id,
                                  metal: worn?.metal ?? "gold",
                                  stone: worn?.stone ?? "none",
                                }
                              : null,
                          }),
                        });
                      }}
                    />
                    {worn && (
                      <>
                        <SelectControl
                          label={`${slot.label} metal`}
                          value={worn.metal}
                          options={METALS}
                          onChange={(id) => {
                            const metal = METALS.find((m) => m.id === id);
                            if (metal)
                              setLook({
                                jewelry: encodeJewelry({
                                  ...jewelry,
                                  [slot.id]: { ...worn, metal: metal.id },
                                }),
                              });
                          }}
                        />
                        <SelectControl
                          label={`${slot.label} stone`}
                          value={worn.stone}
                          options={STONES}
                          onChange={(id) => {
                            const stone = STONES.find((m) => m.id === id);
                            if (stone)
                              setLook({
                                jewelry: encodeJewelry({
                                  ...jewelry,
                                  [slot.id]: { ...worn, stone: stone.id },
                                }),
                              });
                          }}
                        />
                      </>
                    )}
                  </fieldset>
                );
              })}
              <p className="lab-hint">
                Select each worn jewelry slot independently below to fit its
                position, size and material.
              </p>
            </Section>
          )}
          {category === "Imported GLB" && (
            <Section title="Import & attach" open>
              <button
                disabled={loading}
                onClick={() => upload.current?.click()}
              >
                Choose GLB file
              </button>
              <input
                hidden
                ref={upload}
                type="file"
                accept=".glb"
                aria-label="Import GLB"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importFile(f);
                  e.currentTarget.value = "";
                }}
              />
              {imported && (
                <>
                  <p>
                    {imported.name} ·{" "}
                    {Math.round(imported.triangles).toLocaleString()} triangles
                  </p>
                  <SelectControl
                    label="Attach to"
                    value={session.attachment}
                    options={[
                      { id: "head", label: "Head — hair / earrings / hats" },
                      { id: "torso", label: "Torso — clothing / necklaces" },
                      { id: "floor", label: "Floor — full model / shoes" },
                    ]}
                    onChange={(v) => {
                      if (v === "head" || v === "torso" || v === "floor")
                        change({ ...session, attachment: v });
                    }}
                  />
                  <label>
                    <input
                      type="checkbox"
                      checked={session.hideGameHair}
                      onChange={(e) =>
                        change({ ...session, hideGameHair: e.target.checked })
                      }
                    />{" "}
                    Hide game hair while fitting a head attachment
                  </label>
                  {imported.skinned && (
                    <p className="lab-hint">
                      This file has a skeleton. It keeps its own rest shape and
                      follows the chosen attachment; foreign rigs are not
                      retargeted.
                    </p>
                  )}
                  <button onClick={removeImport}>Remove imported model</button>
                  {imported.morphs.map((name) => (
                    <NumberControl
                      key={name}
                      label={`Morph: ${name}`}
                      value={session.morphs[name] ?? 0}
                      min={-1}
                      max={2}
                      onChange={(n) =>
                        change({
                          ...session,
                          morphs: { ...session.morphs, [name]: n },
                        })
                      }
                    />
                  ))}
                </>
              )}
            </Section>
          )}
          <Section title="Selected piece" open>
            <SelectControl
              label="Piece"
              value={selectedPart?.key ?? ""}
              options={[
                { id: "", label: "Choose a piece" },
                ...shown.map((p) => ({ id: p.key, label: pieceLabel(p.key) })),
              ]}
              onChange={setSelected}
            />
            {selectedPart && (
              <SelectControl
                label="Whole piece or individual mesh"
                value={selected}
                options={[
                  { id: selectedPart.key, label: "Whole piece" },
                  ...selectedPart.meshes.map((m) => ({
                    id: m.key,
                    label: m.label,
                  })),
                ]}
                onChange={setSelected}
              />
            )}
            {selectedMesh && (
              <div className="lab-toolbar">
                {selectedMesh.piece ? (
                  <p className="lab-selection">
                    A piece of a split mesh: move, turn and resize it below.
                  </p>
                ) : selectedMesh.split || selectedMesh.splitFailed ? (
                  <button onClick={() => setSplit(selectedMesh.key, null)}>
                    {selectedMesh.splitFailed
                      ? "Couldn’t split this mesh: clear the split"
                      : "Merge the pieces back"}
                  </button>
                ) : (
                  SPLIT_MODES.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setSplit(selectedMesh.key, m.id)}
                    >
                      Split: {m.label.toLowerCase()}
                    </button>
                  ))
                )}
              </div>
            )}
            {selected && (
              <>
                <p className="lab-selection">{selected}</p>
                <PartControls edit={edit} onChange={updateEdit} />
                <button
                  onClick={() => {
                    const next = { ...session.appearance.parts };
                    delete next[selected];
                    change({
                      ...session,
                      appearance: { ...session.appearance, parts: next },
                    });
                  }}
                >
                  Reset selected piece completely
                </button>
              </>
            )}
          </Section>
        </aside>
      </div>
      <footer className="lab-footer">
        <Section title="Keep experiments & save appearance code" open>
          <div className="lab-save-row">
            <label>
              Preset name
              <input
                aria-label="Preset name"
                maxLength={60}
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
              />
            </label>
            <button onClick={savePreset}>Save preset</button>
            <button
              onClick={() =>
                download(
                  "daydaze-character-lab.json",
                  JSON.stringify(session, null, 2),
                )
              }
            >
              Export settings
            </button>
            <button onClick={() => jsonUpload.current?.click()}>
              Import settings
            </button>
            <input
              hidden
              ref={jsonUpload}
              type="file"
              accept=".json"
              aria-label="Import settings file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file)
                  void (async () => {
                    try {
                      if (file.size > 1024 * 1024)
                        throw new Error("Settings must be smaller than 1 MB.");
                      const next = cleanSession(JSON.parse(await file.text()));
                      if (!next)
                        throw new Error(
                          "This is not a valid Character Lab settings file.",
                        );
                      change(next);
                      setNote(
                        "Settings imported. Drop the matching GLB again if needed.",
                      );
                    } catch (error) {
                      setNote(
                        error instanceof Error
                          ? error.message
                          : "Import failed.",
                      );
                    }
                  })();
                e.currentTarget.value = "";
              }}
            />
          </div>
          <div className="lab-presets">
            {Object.keys(presets).map((name) => (
              <div key={name}>
                <button
                  onClick={() => {
                    const next = presets[name];
                    if (next) change(next);
                  }}
                >
                  {name}
                </button>
                <button
                  aria-label={`Delete preset ${name}`}
                  onClick={() => {
                    const next = readPresets();
                    delete next[name];
                    try {
                      localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
                      setPresets(next);
                    } catch {
                      setNote(
                        "Could not delete this preset from browser storage.",
                      );
                    }
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <AppearanceSourceActions
            gameSettings={gameSettings}
            sourceAvailable={source !== null}
            saving={saving}
            saveCode={saveCode}
            reloadSource={reloadSource}
            reset={() => change(INITIAL)}
          />
        </Section>
      </footer>
    </main>
  );
}
