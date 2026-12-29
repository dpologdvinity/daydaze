// The dev panel's scene tree: the live scene graph, folded by default, with a
// search over names and types. Clicking a row selects that object for the
// inspector (and outlines it). Development only.
import { useState } from "react";
import type * as THREE from "three";
import {
  TYPE_FILTERS,
  objectMatchesTypeFilter,
  type TypeFilter,
} from "./inspectorUtil.ts";
import { searchScene } from "./sceneUtil.ts";
import { canvas, patch, useDev } from "./store.ts";
import { Section } from "./widgets.tsx";

/** Rows shown under one node, or as search hits, before "+N more". */
const ROW_LIMIT = 80;

/** One node: a fold arrow (`open` null means no children) and a button that selects it. */
function Row({
  object,
  depth,
  open,
  onToggle,
}: {
  object: THREE.Object3D;
  depth: number;
  open: boolean | null;
  onToggle: () => void;
}) {
  const { selection } = useDev();
  const selected = selection?.object === object;
  return (
    <div
      className="dp-tree-row"
      data-selected={selected}
      data-hidden={!object.visible}
      style={{ paddingLeft: 4 + depth * 12 }}
    >
      <button
        type="button"
        className="dp-tree-btn dp-muted"
        aria-label={open ? "Fold" : "Unfold"}
        onClick={onToggle}
        disabled={open === null}
        style={{ width: 12, textAlign: "center", flexShrink: 0 }}
      >
        {open === null ? "" : open ? "▾" : "▸"}
      </button>
      <button
        type="button"
        className="dp-tree-btn"
        onClick={() => patch({ selection: { object, instanceId: null } })}
        style={{
          flex: 1,
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          textAlign: "left",
        }}
      >
        <span>{object.name || object.type}</span>
        {object.name && (
          <span className="dp-muted" style={{ marginLeft: 4, fontSize: 10 }}>
            {object.type}
          </span>
        )}
        {object.children.length > 0 && (
          <span
            className="dp-muted dp-mono"
            style={{ marginLeft: 4, fontSize: 10 }}
          >
            [{object.children.length}]
          </span>
        )}
      </button>
    </div>
  );
}

/** A node and, when open, its first ROW_LIMIT children, recursively. `expanded` holds the open nodes' uuids. */
function Branch({
  object,
  depth,
  expanded,
  toggle,
}: {
  object: THREE.Object3D;
  depth: number;
  expanded: ReadonlySet<string>;
  toggle: (id: string) => void;
}) {
  const open = expanded.has(object.uuid);
  const kids = object.children;
  return (
    <>
      <Row
        object={object}
        depth={depth}
        open={kids.length === 0 ? null : open}
        onToggle={() => toggle(object.uuid)}
      />
      {open &&
        kids
          .slice(0, ROW_LIMIT)
          .map((k) => (
            <Branch
              key={k.uuid}
              object={k}
              depth={depth + 1}
              expanded={expanded}
              toggle={toggle}
            />
          ))}
      {open && kids.length > ROW_LIMIT && (
        <div
          className="dp-muted"
          style={{ paddingLeft: 18 + depth * 12, fontSize: 10.5 }}
        >
          +{kids.length - ROW_LIMIT} more (search to narrow)
        </div>
      )}
    </>
  );
}

/** The Scene graph section: a folded tree, or a flat list of matches while a search or type filter is active. */
export function SceneTree() {
  // re-reads the live scene on every stats tick
  useDev();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const scene = canvas.scene;
  const trimmed = query.trim();
  const isFlat = trimmed.length > 0 || typeFilter !== "all";

  return (
    <Section
      title="Scene graph"
      right={
        expanded.size > 0 && !isFlat ? (
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => setExpanded(new Set())}
          >
            Collapse all
          </button>
        ) : undefined
      }
    >
      <input
        type="search"
        className="dp-input"
        aria-label="Search the scene"
        placeholder="Search names and types (e.g. PointLight, floor)…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="dp-row" style={{ gap: 4 }}>
        {TYPE_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={typeFilter === f.id}
            onClick={() => setTypeFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="dp-tree">
        {!scene ? (
          <div className="dp-muted" style={{ padding: 6 }}>
            Scene not ready.
          </div>
        ) : isFlat ? (
          <SearchHits scene={scene} query={trimmed} typeFilter={typeFilter} />
        ) : (
          scene.children.map((k) => (
            <Branch
              key={k.uuid}
              object={k}
              depth={0}
              expanded={expanded}
              toggle={toggle}
            />
          ))
        )}
      </div>
    </Section>
  );
}

/** Flat matches for the search text and type filter, capped at ROW_LIMIT with a total count. */
function SearchHits({
  scene,
  query,
  typeFilter,
}: {
  scene: THREE.Scene;
  query: string;
  typeFilter: TypeFilter;
}) {
  let hits: THREE.Object3D[];
  let total: number;
  if (typeFilter === "all") {
    const res = searchScene(scene, query, ROW_LIMIT);
    hits = res.hits;
    total = res.total;
  } else {
    const q = query.toLowerCase();
    hits = [];
    total = 0;
    scene.traverse((o) => {
      if (o === scene) return;
      if (!objectMatchesTypeFilter(o, typeFilter)) return;
      if (q && !`${o.name} ${o.type}`.toLowerCase().includes(q)) return;
      total++;
      if (hits.length < ROW_LIMIT) hits.push(o);
    });
  }
  return (
    <>
      {hits.map((o) => (
        <Row
          key={o.uuid}
          object={o}
          depth={0}
          open={null}
          onToggle={() => {}}
        />
      ))}
      <div className="dp-muted" style={{ padding: "4px 6px", fontSize: 10.5 }}>
        {total} match{total === 1 ? "" : "es"}
        {total > hits.length && `, first ${hits.length} shown`}
      </div>
    </>
  );
}
