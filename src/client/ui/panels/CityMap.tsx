// The city map dialog: a top-down satellite render of the actual 3D city
// (progressive high-res zoom tiles under /map/) paired with a clean vector
// street map toggle, clickable venue pins, bus stops, zoom/pan controls, a
// directory of places per neighborhood, and today's challenges. All geometry
// comes from `src/game/city/layout.ts` and `places.ts`; the SVG user units are
// world meters shifted so the city's north-west corner is the origin, and the
// static layers are built once at module load. Opened from the HUD's map button,
// the Game menu, the bus stop board, or (with `fareTo`) the taxi. Styles are the
// `.city-map*` rules in `../styles/menu.css`.

import { meetAt } from "../../../game/city/traffic/carMeets.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import {
  COURIER_DROPS,
  COURIER_PICKUPS,
} from "../../../game/city/events/courier.ts";
import {
  CHALLENGES,
  isChallengeKind,
} from "../../../game/city/events/challengeKinds.ts";
import { challengeMapTarget } from "../../city/events/cityChallengeSession.ts";
import { courierDesk } from "../../city/events/courierDesk.ts";
import { EventCalendar } from "./EventCalendar.tsx";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from "react";
import {
  BONFIRES,
  BUILDINGS,
  CITY_BOUNDS,
  CITY_SURFACES,
  FOUNTAIN,
  GALLERY_Z,
  PIER,
  PROPS,
  ROAD_EDGES,
  ROAD_NODES,
  SHORE_Z,
  SQUARE_BENCHES,
  VOLLEYBALL,
  WATER_Z,
  isInfill,
} from "../../../game/city/layout.ts";
import {
  CITY_PLACES,
  OUTDOOR_SPOTS,
  VENUE_PLACES,
} from "../../../game/city/places.ts";
import { BUS_STOPS } from "../../../game/city/traffic/transit.ts";
import { walkInFor } from "../../../game/city/buildings/walkIns.ts";
import { NEIGHBORHOOD_NAMES } from "../../city/here.ts";
import {
  CHALLENGE_PAY,
  challengesFor,
  dayOf,
  type ChallengeSave,
} from "../../../game/economy/challenges.ts";
import { PRIZE_TABLES } from "../../../game/economy/prizes.ts";
import { ROOMS, type Spawn } from "../../../game/rooms.ts";

// Opposite corners of the city rectangle; (X0, Z0) is the SVG origin.
const [X0, Z0] = CITY_BOUNDS[0];
const [X1, Z1] = CITY_BOUNDS[2];
/** City size in meters; also the SVG viewBox size at zoom 1. */
const WIDTH = X1 - X0;
const HEIGHT = Z1 - Z0;

/** Zoom limits: 1 shows the whole city, 6 a sixth of its width. */
const MIN_ZOOM = 1;
const MAX_ZOOM = 6;

// The high-res satellite is cut into SAT_COLS x SAT_ROWS tiles, each covering
// an equal share of the city, loaded only once zoomed in (see `visibleTiles`).
const SAT_COLS = 4;
const SAT_ROWS = 4;
const SAT_TILE_W = WIDTH / SAT_COLS;
const SAT_TILE_H = HEIGHT / SAT_ROWS;

/** Limits `v` to the range [lo, hi]. */
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

// Road nodes by id, to resolve each edge's endpoints.
const NODE_BY_ID = new Map(ROAD_NODES.map((n) => [n.id, n]));

/** An SVG path for a closed polygon of world [x, z] points, in map coordinates. */
const toPath = (poly: readonly (readonly [number, number])[]) =>
  `M${poly.map(([x, z]) => `${(x - X0).toFixed(1)},${(z - Z0).toFixed(1)}`).join("L")}Z`;

/** Surface outlines as SVG paths, once: the map never changes. */
const SURFACE_PATHS = CITY_SURFACES.flatMap((s) =>
  s.kind === "road" ? [] : [{ kind: s.kind, d: toPath(s.polygon) }],
);

// Vector-map fill per ground surface kind (roads are drawn separately as segments).
const SURFACE_FILL: Record<
  Exclude<(typeof CITY_SURFACES)[number]["kind"], "road">,
  string
> = {
  sidewalk: "#9ca09b",
  square: "#b2b0a6",
  boardwalk: "#9c7b59",
  sand: "#d8c49a",
  lawn: "#4c7a48",
};

/** Road segments computed once for casings, fills, and dashed centerlines.
 * `width` is in meters; `major` marks roads with two or more lanes. Edges whose
 * nodes are missing are skipped. */
const ROAD_SEGMENTS = ROAD_EDGES.flatMap((edge) => {
  const a = NODE_BY_ID.get(edge.from);
  const b = NODE_BY_ID.get(edge.to);
  if (!a || !b) return [];
  return [
    {
      x1: a.position[0] - X0,
      y1: a.position[1] - Z0,
      x2: b.position[0] - X0,
      y2: b.position[1] - Z0,
      width: edge.width,
      major: edge.lanes >= 2,
    },
  ];
});

/** Building footprints computed once, ordered so venues sit cleanly on top.
 * `isVenue` buildings have a door into a room or a walk-in interior; `shade`
 * is the building's own color, else a fill by kind and height (venue, infill,
 * tall >= 24 m, mid >= 14 m, low); `shadow` is the drop-shadow offset in
 * meters, clamped to 1.2-5.5; `cx`/`cy`/`w`/`h` are the bounding box. */
const BUILDING_PATHS = BUILDINGS.map((b) => {
  const isVenue = Boolean(b.door?.target || walkInFor(b.id)?.venue);
  const infill = isInfill(b);
  const xs = b.footprint.map(([x]) => x - X0);
  const ys = b.footprint.map(([, z]) => z - Z0);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const shade =
    b.color ??
    (isVenue
      ? "#6d6574"
      : infill
        ? "#7b7e7f"
        : b.height >= 24
          ? "#596370"
          : b.height >= 14
            ? "#6e7276"
            : "#857f76");
  const shadow = clamp(b.height * 0.2, 1.2, 5.5);
  return {
    id: b.id,
    d: toPath(b.footprint),
    isVenue,
    shade,
    shadow,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    w: maxX - minX,
    h: maxY - minY,
    sign: b.sign?.text ?? null,
  };
}).sort((a, b) => Number(a.isVenue) - Number(b.isVenue));

/** Tree, palm, and lamp positions computed once for foliage & LOD layers. */
const TREES = PROPS.filter((p) => p.kind === "tree").map((p) => ({
  x: p.position[0] - X0,
  y: p.position[1] - Z0,
}));
const PALMS = PROPS.filter((p) => p.kind === "palm").map((p) => ({
  x: p.position[0] - X0,
  y: p.position[1] - Z0,
}));
const LAMPS = PROPS.filter((p) => p.kind === "lamp").map((p) => ({
  x: p.position[0] - X0,
  y: p.position[1] - Z0,
}));

/** Intersection nodes where 3+ road edges meet, for crosswalk striping. */
const INTERSECTIONS = (() => {
  const degree = new Map<string, number>();
  for (const e of ROAD_EDGES) {
    degree.set(e.from, (degree.get(e.from) ?? 0) + 1);
    degree.set(e.to, (degree.get(e.to) ?? 0) + 1);
  }
  return ROAD_NODES.filter((n) => (degree.get(n.id) ?? 0) >= 3).map((n) => ({
    id: n.id,
    x: n.position[0] - X0,
    y: n.position[1] - Z0,
  }));
})();

// Street names drawn at mid zoom, at world coordinates in meters (the same
// frame as layout.ts; the render subtracts X0/Z0 to get map coordinates).
const STREET_LABELS: readonly { text: string; x: number; y: number }[] = [
  { text: "MAIN AVE", x: 0, y: 0 },
  { text: "GALLERY ROW", x: 0, y: GALLERY_Z },
  { text: "MAPLE DR", x: -320, y: GALLERY_Z },
  { text: "PARK AVE", x: 320, y: GALLERY_Z },
  { text: "SHORE BLVD", x: -120, y: SHORE_Z },
];

// Neighborhood names drawn on both layers, in world meters like STREET_LABELS.
const DISTRICT_LABELS: readonly { text: string; x: number; y: number }[] = [
  { text: "DOWNTOWN", x: 0, y: -96 },
  { text: "NIGHTLIFE ROW", x: 128, y: -96 },
  { text: "ARTS DISTRICT", x: 0, y: -300 },
  { text: "UPTOWN", x: 310, y: -300 },
  { text: "SUBURBIA", x: -340, y: -292 },
  { text: "LITTLE MANILA", x: -320, y: -96 },
  { text: "CHINATOWN & K-TOWN", x: 320, y: -96 },
  { text: "BEACHSIDE", x: 0, y: 310 },
  { text: "FAIRGROUND", x: 310, y: 222 },
];

/** All satellite tile descriptors (SAT_COLS x SAT_ROWS): grid cell, viewBox
 * rectangle and the image under /map/tiles/. */
const SAT_TILES = Array.from({ length: SAT_ROWS * SAT_COLS }, (_, idx) => {
  const col = idx % SAT_COLS;
  const row = Math.floor(idx / SAT_COLS);
  return {
    key: `${col}-${row}`,
    col,
    row,
    x: col * SAT_TILE_W,
    y: row * SAT_TILE_H,
    w: SAT_TILE_W,
    h: SAT_TILE_H,
    href: `/map/tiles/${col}-${row}.webp`,
  };
});

/**
 * Keyboard and screen-reader props for a clickable SVG marker: a focusable
 * button that activates on Enter or Space (SVG groups get neither for free).
 */
function markerProps(name: string, disabled: boolean, go: () => void) {
  return {
    role: "button",
    tabIndex: 0,
    "aria-label": name,
    "aria-disabled": disabled,
    onClick: go,
    onKeyDown: (e: ReactKeyboardEvent<SVGGElement>) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      go();
    },
  };
}

/** Which base layer is drawn: the captured image or the vector street map. */
type MapMode = "satellite" | "vector";

/**
 * The city map: a real top-down satellite view captured from the 3D city with
 * progressive high-res tiles on zoom, plus a switchable vector street map.
 * Closes on Escape or a tap outside the map.
 */
export function CityMap({
  onGo,
  onClose,
  challenges,
  fareTo,
}: {
  onGo: (spawn: Spawn) => void;
  onClose: () => void;
  /** Today's challenges already reached. */
  challenges: ChallengeSave;
  /** In a taxi: the coins a ride to `spawn` costs, shown on each place. */
  fareTo?: (spawn: Spawn) => number;
}) {
  // An active courier run locks map travel (you must drive the cargo) and sets the drop contact.
  const { run } = courierDesk.use();
  const { event: challenge } = challengeMapTarget.use();
  const contacts = run ? [COURIER_DROPS[run.drop]] : COURIER_PICKUPS;
  // Challenges reached today (the save may hold an older day's list, so compare days).
  const day = dayOf(Date.now());
  const done = challenges.day === day ? challenges.done : [];
  const panel = useRef<HTMLDivElement>(null);
  // Pointer position and pan at the start of a drag; null when not dragging.
  const dragStart = useRef<{
    x: number;
    y: number;
    px: number;
    py: number;
  } | null>(null);
  const [mode, setMode] = useState<MapMode>("satellite");
  // The current car meet, re-read every second; the state only changes when a new slot starts.
  const [meet, setMeet] = useState(() => meetAt(wallSeconds() * 1000));
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = meetAt(wallSeconds() * 1000);
      setMeet((previous) => (next.slot === previous.slot ? previous : next));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  // Zoom factor (MIN_ZOOM..MAX_ZOOM) and the view center's offset from the map
  // center in meters, kept inside the map by `clampPan`.
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  // Id of the pin under the pointer, for its label.
  const [hovered, setHovered] = useState<string | null>(null);

  // Move focus into the dialog once on open so Overlay re-renders do not steal focus.
  useEffect(() => {
    panel.current?.querySelector("button")?.focus();
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  // The visible rectangle in map meters (x, y, w, h) and its SVG viewBox. The
  // center is clamped so the view never leaves the city.
  const view = useMemo(() => {
    const w = WIDTH / zoom;
    const h = HEIGHT / zoom;
    const maxPanX = (WIDTH - w) / 2;
    const maxPanY = (HEIGHT - h) / 2;
    const cx = WIDTH / 2 + clamp(pan.x, -maxPanX, maxPanX);
    const cy = HEIGHT / 2 + clamp(pan.y, -maxPanY, maxPanY);
    const x = cx - w / 2;
    const y = cy - h / 2;
    return {
      x,
      y,
      w,
      h,
      viewBox: `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`,
    };
  }, [zoom, pan]);

  // Only fetch/render crisp satellite tiles that intersect the visible viewport
  // (padded 8 m); below 1.35x the overview image alone is sharp enough.
  const visibleTiles = useMemo(() => {
    if (mode !== "satellite" || zoom < 1.35) return [];
    const pad = 8;
    const vx0 = view.x - pad;
    const vy0 = view.y - pad;
    const vx1 = view.x + view.w + pad;
    const vy1 = view.y + view.h + pad;
    return SAT_TILES.filter(
      (t) => t.x + t.w >= vx0 && t.x <= vx1 && t.y + t.h >= vy0 && t.y <= vy1,
    );
  }, [mode, zoom, view]);

  // Keeps a pan offset so the view at zoom `z` stays inside the city.
  const clampPan = (x: number, y: number, z: number) => {
    const maxX = (WIDTH - WIDTH / z) / 2;
    const maxY = (HEIGHT - HEIGHT / z) / 2;
    return { x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) };
  };

  // Zoom by `delta` (clamped, rounded to 2 decimals); back at 1x recenters.
  const adjustZoom = (delta: number) => {
    const next = clamp(Number((zoom + delta).toFixed(2)), MIN_ZOOM, MAX_ZOOM);
    setZoom(next);
    setPan((p) => (next === 1 ? { x: 0, y: 0 } : clampPan(p.x, p.y, next)));
  };

  // One wheel notch is 0.45 zoom (up = in); the page must not scroll meanwhile.
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 0.45 : -0.45);
  };

  // Double-click zooms in 1.6x centered on the clicked point (not on buttons or pins).
  const onDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (
      e.target instanceof Element &&
      e.target.closest("button, .city-map-pin, .city-map-bus")
    )
      return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const worldX = view.x + nx * view.w;
    const worldY = view.y + ny * view.h;
    const nextZoom = clamp(Number((zoom * 1.6).toFixed(2)), MIN_ZOOM, MAX_ZOOM);
    setZoom(nextZoom);
    setPan(clampPan(worldX - WIDTH / 2, worldY - HEIGHT / 2, nextZoom));
  };

  // Starts a drag-pan; only when zoomed in and not pressing a button or pin.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (
      zoom <= 1 ||
      (e.target instanceof Element &&
        e.target.closest("button, .city-map-pin, .city-map-bus"))
    )
      return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStart.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };

  // Converts pointer travel in pixels to meters and pans the opposite way.
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = WIDTH / zoom / rect.width;
    const scaleY = HEIGHT / zoom / rect.height;
    setPan(
      clampPan(
        start.px - (e.clientX - start.x) * scaleX,
        start.py - (e.clientY - start.y) * scaleY,
        zoom,
      ),
    );
  };

  const onPointerUp = () => {
    dragStart.current = null;
  };

  // Detail levels switch on as the player zooms in (thresholds are zoom factors).
  const showMidDetail = zoom >= 1.4;
  const showStreetDetail = zoom >= 2.0;
  const showCloseDetail = zoom >= 2.8;
  const showPinLabels = zoom >= 1.85;

  // Dynamic map scale bar (meters) that stays visually balanced as zoom grows;
  // `scalePercent` is its length as a share of the visible width.
  const scaleMeters = zoom >= 4 ? 25 : zoom >= 2.2 ? 50 : 100;
  const scalePercent = (scaleMeters / view.w) * 100;

  return (
    <div
      className="city-map-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div ref={panel} className="city-map" role="dialog" aria-label="City map">
        <div className="city-map-head">
          <h2>City map</h2>
          <div className="city-map-head-actions">
            <div className="city-map-mode" role="group" aria-label="Map layer">
              <button
                type="button"
                aria-pressed={mode === "satellite"}
                onClick={() => setMode("satellite")}
              >
                Satellite
              </button>
              <button
                type="button"
                aria-pressed={mode === "vector"}
                onClick={() => setMode("vector")}
              >
                Map
              </button>
            </div>
            <span className="city-map-hint">
              {zoom > 1
                ? `${zoom.toFixed(1)}× · Drag to pan`
                : "Scroll or double-click to zoom"}
            </span>
            <button type="button" className="city-map-close" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        {run && (
          <p className="city-map-courier-note">
            Drive to the mint drop marker. Map travel is disabled while carrying
            cargo.
          </p>
        )}
        <div className="city-map-hoods" aria-label="Neighborhoods">
          {CITY_PLACES.map((place) => (
            <button
              key={place.id}
              type="button"
              className="city-map-place"
              disabled={Boolean(run)}
              onClick={() => onGo(place.spawn)}
            >
              {place.label}
              {fareTo && ` · ${fareTo(place.spawn)} coins`}
            </button>
          ))}
        </div>
        <div
          className="city-map-canvas"
          data-zoomed={zoom > 1}
          onWheel={onWheel}
          onDoubleClick={onDoubleClick}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <svg
            viewBox={view.viewBox}
            aria-label={
              mode === "satellite"
                ? "Interactive top-down satellite map of Daydaze"
                : "Interactive street map of Daydaze"
            }
          >
            {/* Layer 1, satellite: a deep-water backdrop, the whole-city
                overview image, then the sharp tiles once zoomed in. Tree and
                palm canopies are drawn over it from the world prop list. */}
            {mode === "satellite" ? (
              <>
                <rect width={WIDTH} height={HEIGHT} fill="#0c2842" />
                <image
                  href="/map/city-sat-overview.webp"
                  x={0}
                  y={0}
                  width={WIDTH}
                  height={HEIGHT}
                  preserveAspectRatio="none"
                />
                {visibleTiles.map((tile) => (
                  <image
                    key={tile.key}
                    href={tile.href}
                    x={tile.x}
                    y={tile.y}
                    width={tile.w}
                    height={tile.h}
                    preserveAspectRatio="none"
                  />
                ))}

                {/* Lush tree & palm canopies matching exact world PROPS positions */}
                <g pointerEvents="none">
                  <g fill="#122116" opacity="0.32">
                    {TREES.map((t, i) => (
                      <circle
                        key={`trs-${i}`}
                        cx={t.x + 1.4}
                        cy={t.y + 1.4}
                        r={3.2}
                      />
                    ))}
                  </g>
                  <g fill="#2e5f34" opacity="0.92">
                    {TREES.map((t, i) => (
                      <circle key={`tr-${i}`} cx={t.x} cy={t.y} r={3.1} />
                    ))}
                  </g>
                  <g fill="#428246" opacity="0.7">
                    {TREES.map((t, i) => (
                      <circle
                        key={`trh-${i}`}
                        cx={t.x - 0.7}
                        cy={t.y - 0.7}
                        r={1.7}
                      />
                    ))}
                  </g>
                  <g fill="#152414" opacity="0.28">
                    {PALMS.map((p, i) => (
                      <circle
                        key={`pms-${i}`}
                        cx={p.x + 1.2}
                        cy={p.y + 1.2}
                        r={2.5}
                      />
                    ))}
                  </g>
                  <g fill="#428540" opacity="0.92">
                    {PALMS.map((p, i) => (
                      <circle key={`pm-${i}`} cx={p.x} cy={p.y} r={2.4} />
                    ))}
                  </g>
                  <g fill="#61a853" opacity="0.72">
                    {PALMS.map((p, i) => (
                      <circle
                        key={`pmh-${i}`}
                        cx={p.x - 0.5}
                        cy={p.y - 0.5}
                        r={1.2}
                      />
                    ))}
                  </g>
                </g>
              </>
            ) : (
              <>
                {/* Layer 2, vector street map: land and ocean gradients, then
                    ground surfaces, pier, roads (casing, fill, detail), and
                    buildings, all from the same layout data as the 3D city. */}
                <defs>
                  <linearGradient id="dd-ocean" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2f85a3" />
                    <stop offset="18%" stopColor="#1b5c80" />
                    <stop offset="55%" stopColor="#123d5e" />
                    <stop offset="100%" stopColor="#0c2842" />
                  </linearGradient>
                  <linearGradient id="dd-land" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3e563b" />
                    <stop offset="70%" stopColor="#46593f" />
                    <stop offset="100%" stopColor="#5c624d" />
                  </linearGradient>
                </defs>

                <rect width={WIDTH} height={HEIGHT} fill="url(#dd-land)" />
                <rect
                  y={WATER_Z - Z0 - 5}
                  width={WIDTH}
                  height={Z1 - WATER_Z + 5}
                  fill="#6ea9b8"
                  opacity="0.65"
                />
                <rect
                  y={WATER_Z - Z0}
                  width={WIDTH}
                  height={Z1 - WATER_Z}
                  fill="url(#dd-ocean)"
                />
                <line
                  x1={0}
                  y1={WATER_Z - Z0}
                  x2={WIDTH}
                  y2={WATER_Z - Z0}
                  stroke="#e9f4f7"
                  strokeWidth="1.6"
                  opacity="0.55"
                />

                {SURFACE_PATHS.map((p, i) => (
                  <path key={i} d={p.d} fill={SURFACE_FILL[p.kind]} />
                ))}

                {/* Pier */}
                <g>
                  <rect
                    x={PIER.x - PIER.half - X0}
                    y={SHORE_Z - Z0 + 18}
                    width={PIER.half * 2}
                    height={PIER.end - (SHORE_Z + 18)}
                    fill="#9c7b59"
                    stroke="#6e543a"
                    strokeWidth="0.6"
                  />
                  <rect
                    x={PIER.x - PIER.head / 2 - X0}
                    y={PIER.end - Z0 - 6}
                    width={PIER.head}
                    height={10}
                    fill="#a88662"
                    stroke="#6e543a"
                    strokeWidth="0.6"
                  />
                </g>

                {/* Roads: a dark casing 2.4 m wider, then the fill; major roads (two or more lanes) are lighter */}
                <g
                  stroke="#20242b"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {ROAD_SEGMENTS.map((r, i) => (
                    <line
                      key={`rc-${i}`}
                      x1={r.x1}
                      y1={r.y1}
                      x2={r.x2}
                      y2={r.y2}
                      strokeWidth={r.width + 2.4}
                    />
                  ))}
                </g>
                <g strokeLinecap="round" strokeLinejoin="round">
                  {ROAD_SEGMENTS.map((r, i) => (
                    <line
                      key={`rf-${i}`}
                      x1={r.x1}
                      y1={r.y1}
                      x2={r.x2}
                      y2={r.y2}
                      stroke={r.major ? "#3e4144" : "#4a4d50"}
                      strokeWidth={r.width}
                    />
                  ))}
                </g>
                {/* Close detail: dashed centerlines on major roads and crosswalk stripes at junctions of three or more roads */}
                {showStreetDetail && (
                  <>
                    <g
                      stroke="#d6b85a"
                      strokeWidth="0.7"
                      strokeDasharray="4 4"
                      strokeLinecap="round"
                      opacity="0.75"
                    >
                      {ROAD_SEGMENTS.filter((r) => r.major).map((r, i) => (
                        <line
                          key={`rl-${i}`}
                          x1={r.x1}
                          y1={r.y1}
                          x2={r.x2}
                          y2={r.y2}
                        />
                      ))}
                    </g>
                    <g
                      stroke="#e8eaed"
                      strokeWidth="0.7"
                      strokeDasharray="1.4 1.4"
                      opacity="0.7"
                    >
                      {INTERSECTIONS.map((n) => (
                        <g key={`xw-${n.id}`}>
                          <line
                            x1={n.x - 6}
                            y1={n.y - 8}
                            x2={n.x + 6}
                            y2={n.y - 8}
                          />
                          <line
                            x1={n.x - 6}
                            y1={n.y + 8}
                            x2={n.x + 6}
                            y2={n.y + 8}
                          />
                          <line
                            x1={n.x - 8}
                            y1={n.y - 6}
                            x2={n.x - 8}
                            y2={n.y + 6}
                          />
                          <line
                            x1={n.x + 8}
                            y1={n.y - 6}
                            x2={n.x + 8}
                            y2={n.y + 6}
                          />
                        </g>
                      ))}
                    </g>
                  </>
                )}

                {/* Building shadows (offset by each building's height-based `shadow`), then footprints; venues get a gold outline */}
                <g fill="#121c18" opacity="0.42">
                  {BUILDING_PATHS.map((b) => (
                    <path
                      key={`bs-${b.id}`}
                      d={b.d}
                      transform={`translate(${b.shadow.toFixed(1)}, ${b.shadow.toFixed(1)})`}
                    />
                  ))}
                </g>
                <g>
                  {BUILDING_PATHS.map((b) => (
                    <path
                      key={`bf-${b.id}`}
                      d={b.d}
                      fill={b.shade}
                      stroke={b.isVenue ? "#ffcf6a" : "#2b2e33"}
                      strokeOpacity={b.isVenue ? 0.65 : 0.5}
                      strokeWidth={b.isVenue ? 0.9 : 0.45}
                    />
                  ))}
                </g>

                {/* Close detail: a small roof block on buildings big enough to carry one */}
                {showStreetDetail && (
                  <g fill="#3a3d42" opacity="0.55" pointerEvents="none">
                    {BUILDING_PATHS.filter((b) => b.w >= 14 && b.h >= 10).map(
                      (b) => (
                        <rect
                          key={`rf-${b.id}`}
                          x={b.cx - b.w * 0.16}
                          y={b.cy - b.h * 0.16}
                          width={b.w * 0.32}
                          height={b.h * 0.32}
                          rx={0.6}
                        />
                      ),
                    )}
                  </g>
                )}

                {/* The square's fountain and the beach volleyball court outline */}
                <circle
                  cx={FOUNTAIN.x - X0}
                  cy={FOUNTAIN.z - Z0}
                  r={FOUNTAIN.r}
                  fill="#2e89ad"
                  stroke="#c9eef5"
                  strokeWidth="0.8"
                />
                <rect
                  x={VOLLEYBALL.x - VOLLEYBALL.half - X0}
                  y={VOLLEYBALL.z - VOLLEYBALL.depth / 2 - Z0}
                  width={VOLLEYBALL.half * 2}
                  height={VOLLEYBALL.depth}
                  fill="none"
                  stroke="#f5ecd4"
                  strokeWidth="0.7"
                  opacity="0.8"
                />

                {/* Mid detail (vector layer): plaza benches, bonfires, and simple tree and palm dots */}
                {showMidDetail && (
                  <>
                    <g fill="#7c6352" opacity="0.9">
                      {SQUARE_BENCHES.map((b, i) => (
                        <rect
                          key={`bn-${i}`}
                          x={b.at[0] - X0 - 1.4}
                          y={b.at[1] - Z0 - 0.6}
                          width={2.8}
                          height={1.2}
                          rx={0.3}
                          transform={`rotate(${(b.yaw * 180) / Math.PI} ${b.at[0] - X0} ${b.at[1] - Z0})`}
                        />
                      ))}
                    </g>
                    <g>
                      {BONFIRES.map(([x, z], i) => (
                        <g key={`bf-${i}`}>
                          <circle
                            cx={x - X0}
                            cy={z - Z0}
                            r={4.2}
                            fill="#ff8f3a"
                            opacity="0.28"
                          />
                          <circle
                            cx={x - X0}
                            cy={z - Z0}
                            r={1.6}
                            fill="#ffb25c"
                          />
                        </g>
                      ))}
                    </g>
                    <g fill="#2e5c31" opacity="0.85">
                      {TREES.map((t, i) => (
                        <circle key={`tr-${i}`} cx={t.x} cy={t.y} r={2.5} />
                      ))}
                    </g>
                    <g fill="#3d7a3f" opacity="0.88">
                      {PALMS.map((p, i) => (
                        <circle key={`pm-${i}`} cx={p.x} cy={p.y} r={2.1} />
                      ))}
                    </g>
                  </>
                )}
              </>
            )}

            {/* Close-up street lamps & building signs (shared across both modes).
                Neither takes pointer events, so pins and drags still work. */}
            {showCloseDetail && (
              <>
                <g fill="#ffe8a3" opacity="0.85" pointerEvents="none">
                  {LAMPS.map((l, i) => (
                    <circle key={`lp-${i}`} cx={l.x} cy={l.y} r={0.75} />
                  ))}
                </g>
                <g
                  textAnchor="middle"
                  dominantBaseline="middle"
                  pointerEvents="none"
                >
                  {BUILDING_PATHS.filter((b) => b.sign).map((b) => (
                    <text
                      key={`sg-${b.id}`}
                      x={b.cx}
                      y={b.cy}
                      fill="#fff4d6"
                      fontSize="3.8"
                      fontWeight="700"
                      stroke="#111"
                      strokeWidth="1.1"
                      paintOrder="stroke"
                    >
                      {b.sign}
                    </text>
                  ))}
                </g>
              </>
            )}

            {/* Shared overlay labels & interactive pins (both layers) */}
            <g
              className="city-map-district-labels"
              textAnchor="middle"
              dominantBaseline="middle"
              pointerEvents="none"
            >
              {DISTRICT_LABELS.map((d) => (
                <text key={d.text} x={d.x - X0} y={d.y - Z0}>
                  {d.text}
                </text>
              ))}
            </g>

            {showMidDetail && (
              <g
                className="city-map-street-labels"
                textAnchor="middle"
                dominantBaseline="middle"
                pointerEvents="none"
              >
                {STREET_LABELS.map((s) => (
                  <text key={s.text} x={s.x - X0} y={s.y - Z0}>
                    {s.text}
                  </text>
                ))}
              </g>
            )}

            {/* The current car meet: a pink dot at its station (the meet changes with the time slot) */}
            <g aria-label={`Car meet: ${meet.theme} at ${meet.station.name}`}>
              <title>
                {meet.theme} · {meet.station.name}
              </title>
              <circle
                cx={meet.at[0] - X0}
                cy={meet.at[1] - Z0}
                r={5}
                fill="#ff59a9"
                stroke="#fff"
                strokeWidth={1.2}
              />
              <text
                x={meet.at[0] - X0 + 7}
                y={meet.at[1] - Z0}
                fontSize={8}
                fill="#fff"
                stroke="#342238"
                strokeWidth={0.5}
                paintOrder="stroke"
              >
                {meet.station.name}
              </text>
            </g>
            {challenge && isChallengeKind(challenge.kind) && (
              <g
                role="img"
                aria-label={CHALLENGES[challenge.kind].destination}
                pointerEvents="none"
              >
                <title>{CHALLENGES[challenge.kind].destination}</title>
                <circle
                  cx={challenge.where[0] - X0}
                  cy={challenge.where[1] - Z0}
                  r={8}
                  fill="none"
                  stroke="#fff3af"
                  strokeWidth={2}
                />
                <circle
                  cx={challenge.where[0] - X0}
                  cy={challenge.where[1] - Z0}
                  r={3}
                  fill="#fff3af"
                />
                <text
                  x={challenge.where[0] - X0 + 10}
                  y={challenge.where[1] - Z0}
                  fontSize={8}
                  fill="#fff3af"
                  stroke="#342238"
                  strokeWidth={0.5}
                  paintOrder="stroke"
                >
                  {CHALLENGES[challenge.kind].destination}
                </text>
              </g>
            )}
            {/* Bus stop markers: click to travel there (disabled while carrying courier cargo) */}
            <g>
              {BUS_STOPS.map((stop) => {
                const cx = stop.at[0] - X0;
                const cy = stop.at[1] - Z0;
                return (
                  <g
                    key={stop.name}
                    className="city-map-bus"
                    {...markerProps(
                      `Bus stop: ${stop.name}`,
                      Boolean(run),
                      () => {
                        if (!run) onGo({ position: stop.at, yaw: stop.yaw });
                      },
                    )}
                  >
                    <title>Bus stop: {stop.name}</title>
                    <rect
                      x={cx - 3.2}
                      y={cy - 3.2}
                      width={6.4}
                      height={6.4}
                      rx={1.5}
                      fill="#1d74d4"
                      stroke="#e8f3ff"
                      strokeWidth="0.9"
                    />
                  </g>
                );
              })}
            </g>

            {/* Courier pickup/drop dots (labels rendered as HTML overlay below
                so title attributes work on both hover and accessibility tools) */}
            <g pointerEvents="none">
              {contacts.map((contact) => {
                const cx = contact.at[0] - X0;
                const cy = contact.at[1] - Z0;
                const active = Boolean(run);
                return (
                  <circle
                    key={contact.label}
                    cx={cx}
                    cy={cy}
                    r={active ? 8 : 6}
                    fill={active ? "#4ff0b7" : "#ffd166"}
                    stroke="#10131c"
                    strokeWidth="1.4"
                  />
                );
              })}
            </g>

            {/* Venue pins: click to travel to the venue's spawn; hover or zoom in for the label */}
            <g>
              {VENUE_PLACES.map((v) => {
                const cx = v.spawn.position[0] - X0;
                const cy = v.spawn.position[1] - Z0;
                const active = hovered === v.label;
                const fareLabel = fareTo ? ` · ${fareTo(v.spawn)} coins` : "";
                return (
                  <g
                    key={v.label}
                    className="city-map-pin"
                    {...markerProps(v.label + fareLabel, Boolean(run), () => {
                      if (!run) onGo(v.spawn);
                    })}
                    onMouseEnter={() => setHovered(v.label)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(v.label)}
                    onBlur={() => setHovered(null)}
                  >
                    <title>
                      {v.label}
                      {fareLabel}
                    </title>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={active ? 5.6 : 4.2}
                      fill="#ff2f9a"
                      stroke="#fff4d6"
                      strokeWidth="1.3"
                    />
                    {(showPinLabels || active) && (
                      <text
                        x={cx}
                        y={cy - 7.5}
                        textAnchor="middle"
                        className="city-map-pin-label"
                      >
                        {v.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Courier labels as HTML spans placed by percent of the visible area
              (hidden when well off screen); the SVG dots above carry no text. */}
          {contacts.map((contact) => {
            const cx = contact.at[0] - X0;
            const cy = contact.at[1] - Z0;
            const left = ((cx - view.x) / view.w) * 100;
            const top = ((cy - view.y) / view.h) * 100;
            if (left < -5 || left > 105 || top < -5 || top > 105) return null;
            return (
              <span
                key={contact.label}
                className="courier-map-marker"
                data-active={Boolean(run)}
                style={{ left: `${left}%`, top: `${top}%` }}
                title={contact.label}
              >
                {run ? "Drop" : "Courier"}
              </span>
            );
          })}

          {/* Compass badge */}
          <div className="city-map-compass" aria-hidden="true">
            <span>N</span>
          </div>

          {/* Dynamic scale bar */}
          <div
            className="city-map-scale"
            style={{ width: `${clamp(scalePercent, 6, 28)}%` }}
            aria-hidden="true"
          >
            <span>{scaleMeters} m</span>
          </div>

          {/* Zoom controls */}
          <div className="city-map-zoom" role="group" aria-label="Map zoom">
            <button
              type="button"
              aria-label="Zoom in"
              disabled={zoom >= MAX_ZOOM}
              onClick={() => adjustZoom(0.6)}
            >
              +
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              disabled={zoom <= MIN_ZOOM}
              onClick={() => adjustZoom(-0.6)}
            >
              −
            </button>
            {zoom > 1 && (
              <button
                type="button"
                aria-label="Reset zoom"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
              >
                ⌖
              </button>
            )}
          </div>

          {/* Map legend */}
          <div className="city-map-legend" aria-hidden="true">
            <span>
              <i className="leg-venue" /> Venue
            </span>
            <span>
              <i className="leg-bus" /> Bus
            </span>
            <span>
              <i className="leg-park" /> Park
            </span>
          </div>
        </div>
        {/* Directory: every venue and outdoor spot, grouped by neighborhood; a hood with none is skipped */}
        <section className="city-places" aria-label="Places">
          <h3>Places</h3>
          {CITY_PLACES.map((hood) => {
            const here = [...VENUE_PLACES, ...OUTDOOR_SPOTS].filter(
              (v) => v.neighborhood === hood.id,
            );
            if (!here.length) return null;
            return (
              <details key={hood.id}>
                <summary>
                  {NEIGHBORHOOD_NAMES[hood.id]} <small>({here.length})</small>
                </summary>
                <ul>
                  {here.map((v) => (
                    <li key={v.label}>
                      <button
                        type="button"
                        disabled={Boolean(run)}
                        onClick={() => onGo(v.spawn)}
                      >
                        {v.label}
                        {fareTo && ` · ${fareTo(v.spawn)} coins`}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </section>
        <EventCalendar />
        {/* Today's challenges, starred once reached (`done`); targets read "or more" or, for lower-is-better games, "or better" */}
        <section className="challenges" aria-label="Today's challenges">
          <h3>Today&apos;s challenges · {CHALLENGE_PAY} coins each</h3>
          <ul>
            {challengesFor(day).map((c) => {
              const table = PRIZE_TABLES[c.game];
              const hit = done.includes(c.game);
              return (
                <li key={c.game} data-done={hit}>
                  <span aria-hidden="true">{hit ? "★" : "☆"}</span>
                  {table.label}: {table.format(c.target)}
                  {table.lower ? " or better" : " or more"}
                  <small> at {ROOMS[table.room].name}</small>
                  {hit && <span className="sr-only"> (done)</span>}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
