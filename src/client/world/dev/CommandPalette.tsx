// Command palette overlay for the dev panel (Ctrl+K / Cmd+K or header search
// icon): fuzzy-searches rooms, city spots, minigames, club nights, dev events,
// tabs, and panel actions. Development only.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEV_EVENTS,
  devStartEvent,
  devStartNight,
} from "../../city/events/eventClocks.ts";
import { devStartDanceOff } from "../../rooms/nightlife/pulse/danceOffClock.ts";
import { BUILDINGS } from "../../../game/city/layout.ts";
import { spotFor } from "../../../game/city/spots.ts";
import { CLUB_NIGHTS } from "../../../game/events/events.ts";
import { MINIGAME_IDS, type MinigameId } from "../../../game/hotspots.ts";
import { ROOMS, isRoomId, type RoomId } from "../../../game/rooms.ts";
import { searchCommands, type CommandEntry } from "./commandSearch.ts";
import {
  devState,
  goAndTeleport,
  patch,
  resetPrefs,
  type DevTab,
} from "./store.ts";

/** Palette labels for switching to each tab. */
const TAB_LABELS: readonly { id: DevTab; label: string }[] = [
  { id: "go", label: "Go tab" },
  { id: "view", label: "View tab" },
  { id: "player", label: "Player tab" },
  { id: "render", label: "Render tab" },
  { id: "scene", label: "Scene tab" },
  { id: "audio", label: "Audio tab" },
  { id: "net", label: "Net tab" },
];

/**
 * The searchable command list. `open` shows it; `onGo` travels to a room,
 * `onGame` opens a minigame, `onScreenshot` takes the PNG, `onToggleHud`
 * (optional) hides the HUD (else a body class does). Running a command closes it.
 */
export function CommandPalette({
  open,
  onClose,
  onGo,
  onGame,
  onScreenshot,
  onToggleHud,
}: {
  open: boolean;
  onClose: () => void;
  onGo: (room: RoomId) => void;
  onGame: (game: MinigameId) => void;
  onScreenshot: () => void;
  onToggleHud?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  // every command, built once per set of callbacks
  const items = useMemo<CommandEntry[]>(() => {
    const list: CommandEntry[] = [];
    for (const id of Object.keys(ROOMS)) {
      if (!isRoomId(id)) continue;
      list.push({
        id: `room:${id}`,
        kind: "room",
        label: id,
        keywords: `jump teleport room ${id}`,
        run: () => onGo(id),
      });
    }
    for (const b of BUILDINGS) {
      list.push({
        id: `spot:${b.id}`,
        kind: "spot",
        label: b.id,
        keywords: `city building spot teleport ${b.id}`,
        // travels to the city first when elsewhere, then teleports on arrival
        run: () => {
          const spot = spotFor(b.id);
          if (spot) {
            goAndTeleport(
              "city",
              spot.position[0],
              spot.position[1],
              spot.yaw,
              onGo,
            );
          }
        },
      });
    }
    for (const g of MINIGAME_IDS) {
      list.push({
        id: `game:${g}`,
        kind: "game",
        label: g,
        keywords: `minigame play launch ${g}`,
        run: () => onGame(g),
      });
    }
    for (const n of CLUB_NIGHTS) {
      list.push({
        id: `night:${n.id}`,
        kind: "night",
        label: n.id,
        keywords: `club night event ${n.id}`,
        run: () => devStartNight(n.id),
      });
    }
    for (const ev of DEV_EVENTS) {
      list.push({
        id: `event:${ev}`,
        kind: "event",
        label: ev,
        keywords: `start event ${ev}`,
        run: () => devStartEvent(ev),
      });
    }
    list.push({
      id: "event:dance-off",
      kind: "event",
      label: "dance-off",
      keywords: "start event dance off pulse",
      run: () => devStartDanceOff(),
    });
    for (const t of TAB_LABELS) {
      list.push({
        id: `tab:${t.id}`,
        kind: "tab",
        label: t.label,
        keywords: `switch tab open ${t.id}`,
        run: () => patch({ tab: t.id, minimized: false }),
      });
    }
    list.push(
      {
        id: "action:wireframe",
        kind: "action",
        label: "Toggle wireframe",
        keywords: "render view mesh",
        run: () => patch({ wireframe: !devState().wireframe }),
      },
      {
        id: "action:freeCam",
        kind: "action",
        label: "Toggle free cam",
        keywords: "camera fly orbit",
        run: () => patch({ freeCam: !devState().freeCam }),
      },
      {
        id: "action:helpers",
        kind: "action",
        label: "Toggle grid + axes",
        keywords: "helpers view debug",
        run: () => patch({ helpers: !devState().helpers }),
      },
      {
        id: "action:halfRes",
        kind: "action",
        label: "Toggle half res",
        keywords: "resolution scale perf",
        run: () => patch({ halfRes: !devState().halfRes }),
      },
      {
        id: "action:pause",
        kind: "action",
        label: "Toggle pause",
        keywords: "freeze stop time",
        run: () => patch({ paused: !devState().paused }),
      },
      {
        id: "action:screenshot",
        kind: "action",
        label: "Screenshot PNG",
        keywords: "capture image save png",
        run: onScreenshot,
      },
      {
        id: "action:toggleHud",
        kind: "action",
        label: "Toggle HUD",
        keywords: "hide show ui overlay",
        run: () => {
          if (onToggleHud) {
            onToggleHud();
            return;
          }
          document.body.classList.toggle("dp-hud-hidden");
        },
      },
      {
        id: "action:reset",
        kind: "action",
        label: "Reset panel layout & switches",
        keywords: "default prefs opacity position",
        run: () => resetPrefs(),
      },
    );
    return list;
  }, [onGame, onGo, onScreenshot, onToggleHud]);

  const results = useMemo(
    () => searchCommands(items, query, 24),
    [items, query],
  );
  // keep the highlighted row inside a shrinking result list
  const safeIndex =
    results.length === 0 ? 0 : Math.min(activeIndex, results.length - 1);

  if (!open) return null;

  const runItem = (item: CommandEntry | undefined) => {
    if (!item) return;
    item.run();
    onClose();
  };

  return (
    <div
      className="dp-palette-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="dp-palette"
        role="dialog"
        aria-label="Dev command palette"
      >
        <input
          ref={inputRef}
          type="search"
          className="dp-input dp-palette-input"
          placeholder="Jump to room, spot, game, event, or action…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((i) =>
                results.length === 0 ? 0 : (i + 1) % results.length,
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((i) =>
                results.length === 0
                  ? 0
                  : (i - 1 + results.length) % results.length,
              );
            } else if (e.key === "Enter") {
              e.preventDefault();
              runItem(results[safeIndex]);
            }
          }}
        />
        <div className="dp-palette-list">
          {results.length === 0 ? (
            <div className="dp-muted" style={{ padding: "8px 10px" }}>
              No matching commands.
            </div>
          ) : (
            results.map((item, i) => (
              <button
                key={item.id}
                type="button"
                className="dp-palette-item"
                data-active={i === safeIndex}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => runItem(item)}
              >
                <span className="dp-palette-kind">{item.kind}</span>
                <span className="dp-palette-label">{item.label}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
