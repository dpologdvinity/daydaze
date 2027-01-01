// The dev panel itself, outside the Canvas: compact draggable header with
// live low-tier budget readouts, minimized pill mode, and tabbed sections.
// Press ` (backquote) to show or hide it; position, tab, minimized state,
// folded sections and view switches are remembered. Development only; see
// DevTools.tsx.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import * as THREE from "three";
import { ADULT_OK } from "../../adult.ts";
import {
  cityHour,
  setDevHour,
  setDevWeather,
  type DevWeather,
} from "../../city/weather/daylight.ts";
import {
  DEV_EVENTS,
  devStartEvent,
  devStartNight,
} from "../../city/events/eventClocks.ts";
import {
  clearDoses,
  dosesOnboard,
  getMeters,
  skipAhead,
  take,
} from "../../effects/high.ts";
import {
  netCounts,
  netLogVersion,
  subscribeNetLog,
} from "../../net/devNetLog.ts";
import { devStartDanceOff } from "../../rooms/nightlife/pulse/danceOffClock.ts";
import { BUILDINGS } from "../../../game/city/layout.ts";
import { spotFor } from "../../../game/city/spots.ts";
import { CLUB_NIGHTS } from "../../../game/events/events.ts";
import {
  DOSES,
  STRAINS,
  SUBSTANCES,
  isDose,
  type Dose,
  type Strain,
} from "../../../game/effects/substances.ts";
import { MINIGAME_IDS, type MinigameId } from "../../../game/hotspots.ts";
import { REACTIONS, type ReactionId } from "../../../game/social/reactions.ts";
import { ROOMS, isRoomId, type RoomId } from "../../../game/rooms.ts";
import {
  clearCamOverride,
  formatCamOverride,
  getCamOverride,
  setCamOverride,
  subscribeCamOverride,
} from "../camOverride.ts";
import {
  playCough,
  playNoseBlow,
  playSneeze,
  playSneezeBuildUp,
  playSniffle,
} from "../../../audio/coldSounds.ts";
import {
  COUGH_MAX_DIST,
  ELBOW_RANGE_MULT,
  SNEEZE_MAX_DIST,
  TISSUE_RANGE_MULT,
  coldLabel,
  coldStage,
  coughSuppressed,
  feverLevel,
  feverPatchActive,
  feverTempF,
  germCloudChance,
  isImmune,
  pruneGermClouds,
  sickAvoidance,
  symptomPhase,
  symptomsSuppressed,
  tissueReady,
  type CoverKind,
} from "../../../game/health/cold.ts";
import {
  formatReachPct,
  measureColdReach,
} from "../../../game/health/coldReach.ts";
import {
  coldDesk,
  collectReachCharacters,
  healNearestNpc,
  infectNearestNpc,
  simulateSneezeOnPlayer,
  spawnGermCloud,
} from "../cold.ts";
import { playerSpot } from "../playerSpot.ts";
import { react } from "../reaction.ts";
import { AudioTab } from "./AudioTab.tsx";
import { CommandPalette } from "./CommandPalette.tsx";
import { isEditableTarget } from "./format.ts";
import { GoExtras } from "./GoExtras.tsx";
import {
  loadRecentJumps,
  recordRecentJump,
  saveRecentJumps,
  type RecentJump,
} from "./goHistory.ts";
import { Inspector } from "./Inspector.tsx";
import { NetLog } from "./NetExtras.tsx";
import { PlayerExtras } from "./PlayerExtras.tsx";
import { RenderSection } from "./RenderSection.tsx";
import { SceneTree } from "./SceneTree.tsx";
import { captureScreenshot, ViewExtras } from "./ViewExtras.tsx";
import {
  MAX_PANEL_OPACITY,
  MAX_WALK_SPEED,
  MIN_PANEL_HEIGHT,
  MIN_PANEL_OPACITY,
  MIN_PANEL_WIDTH,
  MIN_WALK_SPEED,
  WALK_SPEED_PRESETS,
  actions,
  canvas,
  devState,
  goAndTeleport,
  patch,
  resetPrefs,
  setDevRoom,
  useDev,
  type DevTab,
} from "./store.ts";
import {
  CopyButton,
  Pick,
  Section,
  SliderRow,
  Toggle,
  budgetTone,
  formatHour,
  fpsTone,
} from "./widgets.tsx";
import "./devPanel.css";

/** One-tap city hours (0-24): dawn 6:00, noon, golden hour 18:30 and night 22:00. */
const HOUR_PRESETS = [
  { label: "Dawn", hour: 6 },
  { label: "Noon", hour: 12 },
  { label: "Golden", hour: 18.5 },
  { label: "Night", hour: 22 },
] as const;

/** Weather overrides; Auto (null) follows the URL flag or the live weather. */
const WEATHER_OPTIONS: readonly { label: string; value: DevWeather }[] = [
  { label: "Auto", value: null },
  { label: "Clear", value: "clear" },
  { label: "Rain", value: "rain" },
  { label: "Storm", value: "storm" },
  { label: "Snow", value: "snow" },
];

/** City building ids for the spot picker, sorted. */
const SPOT_IDS: readonly string[] = BUILDINGS.map((b) => b.id).sort();

/** Every reaction the Reactions section can trigger. */
const REACTION_IDS = Object.keys(REACTIONS).filter(
  (k): k is ReactionId => k in REACTIONS,
);

/** Every dose the adult-only Substances section can trigger. */
const DOSE_IDS: readonly Dose[] = Object.keys(DOSES).filter(isDose);

/** The tabs always shown; "net" is appended once online frames exist. */
const BASE_TABS: readonly { id: DevTab; label: string }[] = [
  { id: "go", label: "Go" },
  { id: "view", label: "View" },
  { id: "player", label: "Player" },
  { id: "render", label: "Render" },
  { id: "scene", label: "Scene" },
  { id: "audio", label: "Audio" },
];

/** Live cold controls inside the dev panel (Player tab). */
function ColdSection() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  const cold = coldDesk.cold;
  const stage = coldStage(cold, now);
  const phase = symptomPhase(cold, now);
  const avoid = sickAvoidance(cold, now);
  const fever = feverLevel(cold, now);
  const tempF = feverTempF(cold, now);
  const left = cold.endsAt !== null ? Math.max(0, cold.endsAt - now) : 0;
  const reachRows = coldDesk.showInfectionRange
    ? measureColdReach(
        {
          x: playerSpot.x,
          z: playerSpot.z,
          yaw: coldDesk.yaw,
          masked: cold.masked,
        },
        collectReachCharacters(now),
        { limit: 5, avoidRadius: avoid.radius },
      )
    : [];
  const activeClouds = coldDesk.showInfectionRange
    ? pruneGermClouds(coldDesk.germClouds, now)
    : [];
  const simulateCoveredSneeze = (coverKind: CoverKind) => {
    const sin = Math.sin(coldDesk.yaw);
    const cos = Math.cos(coldDesk.yaw);
    coldDesk.onExpose?.({
      fromPos: [playerSpot.x + sin * 0.8, playerSpot.z + cos * 0.8],
      fromYaw: coldDesk.yaw + Math.PI,
      sneezerMasked: false,
      severity: "mild",
      kind: "sneeze",
      coverKind,
    });
  };
  const spawnTestCloud = (source: "sneeze" | "cough") => {
    const ts = Date.now();
    spawnGermCloud({
      fromPos: [playerSpot.x, playerSpot.z],
      fromY: playerSpot.y,
      fromYaw: coldDesk.yaw,
      now: ts,
      severity: "mild",
      source,
      indoor: coldDesk.onBedOrCouch,
      sneezerMasked: false,
      coverKind: "none",
      fromId: "npc",
    });
    setNow(ts);
  };
  const playerIsSick =
    stage === "mild" || stage === "severe" || stage === "flu";
  return (
    <Section title="Cold & health">
      <div className="dp-muted" style={{ marginBottom: 6 }}>
        {coldLabel(cold, now)} ({stage}
        {phase !== "none" ? `/${phase}` : ""}) · Energy{" "}
        {Math.round(cold.energy)}%
        {cold.exposures > 0 ? ` · Exp ${cold.exposures}` : ""}
        {cold.masked ? " · Mask" : ""}
        {tissueReady(cold, now) ? " · Tissue ready" : ""}
        {symptomsSuppressed(cold, now) ? " · Eased" : ""}
        {coughSuppressed(cold, now) ? " · Drops" : ""}
        {feverPatchActive(cold, now) ? " · Patch" : ""}
        {isImmune(cold, now) ? " · Immune" : ""}
        {fever >= 0.2
          ? ` · Fever ${tempF.toFixed(1)}°F (${Math.round(fever * 100)}%)`
          : ""}
        {avoid.radius > 0 ? ` · Avoid ${avoid.radius}m` : ""}
        {left > 0 ? ` · ${Math.ceil(left / 1000)}s left` : ""}
      </div>
      <div className="dp-grid-3">
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugStart?.("mild")}
        >
          Mild cold
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugStart?.("severe")}
        >
          Bad cold
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugStart?.("flu")}
        >
          Flu
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugClear?.()}
        >
          Clear
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onSneeze?.()}
        >
          Sneeze
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => simulateSneezeOnPlayer(false, "mild")}
        >
          Sneezed on (mild)
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => simulateSneezeOnPlayer(false, "flu")}
        >
          Sneezed on (flu)
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => simulateCoveredSneeze("elbow")}
        >
          Sneezed on (elbow)
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => simulateCoveredSneeze("tissue")}
        >
          Sneezed on (tissue)
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => spawnTestCloud("sneeze")}
        >
          Spawn cloud (sneeze)
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => spawnTestCloud("cough")}
        >
          Spawn cloud (cough)
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => {
            coldDesk.germClouds = [];
            setNow(Date.now());
          }}
        >
          Clear clouds
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => {
            playSneezeBuildUp(0);
            coldDesk.sneezeBuildUpUntil = Date.now() + 1800;
            coldDesk.pendingSneezeCovered = false;
            window.setTimeout(() => {
              coldDesk.sneezeBuildUpUntil = 0;
              coldDesk.onSneeze?.();
            }, 1800);
            setNow(Date.now());
          }}
        >
          Build-up sneeze
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => {
            coldDesk.pendingSneezeCovered = true;
            coldDesk.onNotice?.("Covered pending sneeze!");
            setNow(Date.now());
          }}
        >
          Cover sneeze
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() =>
            coldDesk.onStartArg?.("npc-sneezed", [0, 0], true, "severe")
          }
        >
          Test argue
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => infectNearestNpc()}
        >
          Sick nearest NPC
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => healNearestNpc()}
        >
          Heal nearest NPC
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => {
            coldDesk.showColdLabels = !coldDesk.showColdLabels;
            setNow(Date.now());
          }}
        >
          {coldDesk.showColdLabels ? "Hide cold labels" : "Show cold labels"}
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => {
            coldDesk.showInfectionRange = !coldDesk.showInfectionRange;
            setNow(Date.now());
          }}
        >
          {coldDesk.showInfectionRange ? "Hide reach" : "Show reach"}
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugToggleMask?.()}
        >
          {cold.masked ? "Mask off" : "Mask on"}
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugToggleRest?.()}
        >
          {cold.resting ? "Get up" : "Rest"}
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugSetEnergy?.(20)}
        >
          Energy 20%
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugSetEnergy?.(0)}
        >
          Pass out (0%)
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugSetEnergy?.(100)}
        >
          Energy 100%
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDrink?.()}
        >
          Drink water
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onDebugMedicine?.()}
        >
          Medicine
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onTissue?.()}
        >
          Tissue ({cold.tissues})
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onBuyTissues?.()}
        >
          Buy tissues
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onCoughDrop?.()}
        >
          Cough drop ({cold.coughDrops})
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onBuyCoughDrops?.()}
        >
          Buy drops
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onFeverPatch?.()}
        >
          Fever patch ({cold.feverPatches})
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onBuyFeverPatches?.()}
        >
          Buy patches
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => coldDesk.onFluTest?.()}
        >
          Flu test
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => {
            coldDesk.onDebugClearImmunity?.();
            setNow(Date.now());
          }}
        >
          Clear immunity
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => playSneeze(0, coldDesk.isFemale)}
        >
          Sneeze SFX
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => playSneezeBuildUp(0)}
        >
          Build-up SFX
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() =>
            playCough(
              cold.severity === "severe" || cold.severity === "flu",
              0,
              coldDesk.isFemale,
            )
          }
        >
          Cough SFX
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => playSniffle(0)}
        >
          Sniffle SFX
        </button>
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={() => playNoseBlow(0)}
        >
          Nose blow SFX
        </button>
      </div>
      {coldDesk.showInfectionRange && (
        <div
          className="dp-mono"
          style={{
            marginTop: 6,
            fontSize: 10,
            lineHeight: 1.45,
            borderTop: "1px solid rgba(255,255,255,0.1)",
            paddingTop: 4,
          }}
        >
          <div className="dp-muted">
            Reach (if sick): sneeze {SNEEZE_MAX_DIST}m · cough {COUGH_MAX_DIST}m
            {avoid.radius > 0 ? ` · avoid ${avoid.radius}m` : ""}
            {cold.masked ? " · masked (0%)" : ""}
            {!playerIsSick ? " · you healthy" : ""}
          </div>
          <div className="dp-muted">
            Cover: elbow {(SNEEZE_MAX_DIST * ELBOW_RANGE_MULT).toFixed(2)}m/
            {(COUGH_MAX_DIST * ELBOW_RANGE_MULT).toFixed(2)}m · tissue{" "}
            {(SNEEZE_MAX_DIST * TISSUE_RANGE_MULT).toFixed(2)}m/
            {(COUGH_MAX_DIST * TISSUE_RANGE_MULT).toFixed(2)}m
          </div>
          {reachRows.length === 0 ? (
            <div className="dp-muted">No mounted NPCs within 12m.</div>
          ) : (
            reachRows.map((r) => (
              <div
                key={r.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 6,
                }}
              >
                <span>
                  {r.id}
                  {r.sick ? " [SICK]" : ""}
                </span>
                <span>{r.dist.toFixed(2)}m</span>
                <span>
                  you→ {formatReachPct(r.outSneeze)}/
                  {formatReachPct(r.outCough)}
                </span>
                <span>
                  →you {formatReachPct(r.inSneeze)}/{formatReachPct(r.inCough)}
                </span>
              </div>
            ))
          )}
          <div
            className="dp-muted"
            style={{
              marginTop: 4,
              borderTop: "1px solid rgba(255,255,255,0.08)",
              paddingTop: 4,
            }}
          >
            Germ clouds: {activeClouds.length}
          </div>
          {activeClouds.map((c, idx) => {
            const d = Math.hypot(
              playerSpot.x - c.pos[0],
              playerSpot.z - c.pos[1],
            );
            const leftS = Math.max(0, Math.ceil((c.expiresAt - now) / 1000));
            const chance = germCloudChance(
              c,
              [playerSpot.x, playerSpot.z],
              now,
              cold.masked,
              "player",
            );
            return (
              <div
                key={`${c.createdAt}-${idx}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 6,
                }}
              >
                <span>
                  {c.source} ({c.severity}, {c.indoor ? "in" : "out"}
                  {c.fromId ? `, ${c.fromId}` : ""})
                </span>
                <span>{d.toFixed(2)}m</span>
                <span>{leftS}s</span>
                <span>{formatReachPct(chance)}</span>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

/** Rooms, games, events, the city hour presets and teleport/position URL. */
function GoSection({
  onGo,
  onGame,
}: {
  onGo: (room: RoomId) => void;
  onGame: (game: MinigameId) => void;
}) {
  const { player, playerYaw, devHour: hour, devWeather: weather } = useDev();
  const [roomQuery, setRoomQuery] = useState("");
  const [tpX, setTpX] = useState("0");
  const [tpZ, setTpZ] = useState("0");
  const [recentJumps, setRecentJumps] = useState<RecentJump[]>(loadRecentJumps);
  const pushJump = (entry: Omit<RecentJump, "at">) => {
    const next = recordRecentJump(recentJumps, entry);
    setRecentJumps(next);
    saveRecentJumps(next);
  };
  const jumpRoom = (id: RoomId) => {
    pushJump({ label: id, room: id });
    onGo(id);
  };
  const roomIds = useMemo(() => {
    const all = Object.keys(ROOMS);
    const q = roomQuery.trim().toLowerCase();
    return q ? all.filter((id) => id.toLowerCase().includes(q)) : all;
  }, [roomQuery]);

  const currentHour = hour ?? cityHour();

  return (
    <>
      <Section title="Jump">
        <div className="dp-field">
          <input
            type="search"
            className="dp-input"
            aria-label="Filter rooms"
            placeholder="Filter rooms…"
            value={roomQuery}
            onChange={(e) => setRoomQuery(e.target.value)}
          />
          {roomQuery.trim() && roomIds.length > 0 && roomIds.length <= 12 && (
            <div className="dp-row" style={{ gap: 4, marginTop: 2 }}>
              {roomIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="dp-btn dp-btn-sm"
                  onClick={() => isRoomId(id) && jumpRoom(id)}
                >
                  {id}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="dp-grid-2">
          <Pick
            label="room"
            options={roomIds}
            onPick={(v) => isRoomId(v) && jumpRoom(v)}
          />
          <Pick
            label="game"
            options={MINIGAME_IDS}
            onPick={(v) => {
              const g = MINIGAME_IDS.find((id) => id === v);
              if (g) onGame(g);
            }}
          />
          <Pick
            label="event night"
            options={CLUB_NIGHTS.map((n) => n.id)}
            onPick={devStartNight}
          />
          <Pick
            label="start event"
            options={[...DEV_EVENTS, "dance-off"]}
            onPick={(v) => {
              if (v === "dance-off") devStartDanceOff();
              const e = DEV_EVENTS.find((id) => id === v);
              if (e) devStartEvent(e);
            }}
          />
        </div>
      </Section>

      <Section title="City clock">
        <SliderRow
          label="Hour"
          min={0}
          max={23.75}
          step={0.25}
          value={currentHour}
          display={formatHour(currentHour)}
          onChange={(h) => {
            patch({ devHour: h });
            setDevHour(h);
          }}
        />
        <div className="dp-row" style={{ gap: 4 }}>
          {HOUR_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="dp-btn dp-btn-sm"
              data-active={hour === p.hour}
              onClick={() => {
                patch({ devHour: p.hour });
                setDevHour(p.hour);
              }}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={hour === null}
            onClick={() => {
              patch({ devHour: null });
              setDevHour(null);
            }}
          >
            Real
          </button>
        </div>
      </Section>

      <Section title="Weather">
        <div className="dp-row" style={{ gap: 4 }}>
          {WEATHER_OPTIONS.map((w) => (
            <button
              key={w.label}
              type="button"
              className="dp-btn dp-btn-sm"
              data-active={weather === w.value}
              onClick={() => {
                patch({ devWeather: w.value });
                setDevWeather(w.value);
              }}
            >
              {w.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Teleport">
        <div className="dp-row" style={{ justifyContent: "space-between" }}>
          <span className="dp-mono dp-muted" style={{ fontSize: 10.5 }}>
            {player
              ? `at ${player} · yaw ${playerYaw.toFixed(2)}`
              : "Waiting for player…"}
          </span>
        </div>
        <div className="dp-row">
          <button
            type="button"
            className="dp-btn dp-btn-accent"
            onClick={() => actions.teleport?.()}
          >
            Teleport to view
          </button>
          <button
            type="button"
            className="dp-btn"
            onClick={() => actions.teleportToNearestNpc?.()}
          >
            Teleport to nearest NPC
          </button>
          {player && (
            <CopyButton
              label="Copy ?at=&yaw="
              getText={() => {
                const live = canvas.playerPose();
                if (live) {
                  return `at=${live.pos}&yaw=${live.yaw.toFixed(2)}`;
                }
                return `at=${player.replace(/\s+/g, "")}&yaw=${playerYaw.toFixed(2)}`;
              }}
            />
          )}
        </div>
        <div className="dp-row" style={{ flexWrap: "nowrap" }}>
          <label className="dp-axis-field" style={{ flex: 1 }}>
            <span className="dp-axis-tag" data-axis={0}>
              X
            </span>
            <input
              type="number"
              className="dp-axis-input"
              aria-label="Teleport X"
              step={1}
              value={tpX}
              onChange={(e) => setTpX(e.target.value)}
            />
          </label>
          <label className="dp-axis-field" style={{ flex: 1 }}>
            <span className="dp-axis-tag" data-axis={2}>
              Z
            </span>
            <input
              type="number"
              className="dp-axis-input"
              aria-label="Teleport Z"
              step={1}
              value={tpZ}
              onChange={(e) => setTpZ(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              const x = Number(tpX);
              const z = Number(tpZ);
              actions.teleportTo?.(x, z);
            }}
          >
            Go
          </button>
        </div>
        <Pick
          label="city spot"
          options={SPOT_IDS}
          onPick={(id) => {
            const spot = spotFor(id);
            if (spot) {
              pushJump({
                label: id,
                room: "city",
                x: spot.position[0],
                z: spot.position[1],
                yaw: spot.yaw,
              });
              goAndTeleport(
                "city",
                spot.position[0],
                spot.position[1],
                spot.yaw,
                onGo,
              );
            }
          }}
        />
      </Section>

      <GoExtras
        onGo={onGo}
        recentJumps={recentJumps}
        onJumpRecent={(jump) => {
          pushJump(jump);
          if (jump.x !== undefined && jump.z !== undefined) {
            if (isRoomId(jump.room)) {
              goAndTeleport(jump.room, jump.x, jump.z, jump.yaw, onGo);
            } else {
              actions.teleportTo?.(jump.x, jump.z, jump.yaw);
            }
          } else if (isRoomId(jump.room)) onGo(jump.room);
        }}
      />
    </>
  );
}

/** Where the panel sits while dragged; saved once on release. */
function useDrag(): {
  at: readonly [number, number] | null;
  onPointerDown: (e: ReactPointerEvent) => void;
} {
  const saved = useDev().at;
  const [dragAt, setDragAt] = useState<readonly [number, number] | null>(null);
  const from = useRef<{ x: number; y: number; left: number; top: number }>(
    null,
  );
  const onPointerDown = (e: ReactPointerEvent) => {
    const panel = e.currentTarget.closest("[data-dev-panel]");
    if (!(panel instanceof HTMLElement)) return;
    const r = panel.getBoundingClientRect();
    from.current = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
    let last: readonly [number, number] = [r.left, r.top];
    const move = (ev: PointerEvent) => {
      const f = from.current;
      if (!f) return;
      last = [
        Math.max(0, f.left + ev.clientX - f.x),
        Math.max(0, f.top + ev.clientY - f.y),
      ];
      setDragAt(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      from.current = null;
      setDragAt(null);
      patch({ at: last });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return { at: dragAt ?? saved, onPointerDown };
}

/** Panel width/height while dragged from the bottom-right grip; saved on release. */
function useResize(): {
  size: readonly [number, number] | null;
  onPointerDown: (e: ReactPointerEvent) => void;
} {
  const saved = useDev().size;
  const [dragSize, setDragSize] = useState<readonly [number, number] | null>(
    null,
  );
  const from = useRef<{ x: number; y: number; w: number; h: number }>(null);
  const onPointerDown = (e: ReactPointerEvent) => {
    e.stopPropagation();
    const panel = e.currentTarget.closest("[data-dev-panel]");
    if (!(panel instanceof HTMLElement)) return;
    const r = panel.getBoundingClientRect();
    from.current = { x: e.clientX, y: e.clientY, w: r.width, h: r.height };
    let last: readonly [number, number] = [r.width, r.height];
    const move = (ev: PointerEvent) => {
      const f = from.current;
      if (!f) return;
      const maxW = Math.max(MIN_PANEL_WIDTH, window.innerWidth - 16);
      const maxH = Math.max(MIN_PANEL_HEIGHT, window.innerHeight - 16);
      last = [
        Math.round(
          Math.min(maxW, Math.max(MIN_PANEL_WIDTH, f.w + ev.clientX - f.x)),
        ),
        Math.round(
          Math.min(maxH, Math.max(MIN_PANEL_HEIGHT, f.h + ev.clientY - f.y)),
        ),
      ];
      setDragSize(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      from.current = null;
      setDragSize(null);
      patch({ size: last });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return { size: dragSize ?? saved, onPointerDown };
}

/** Adult-mode only (rendered only when `ADULT_OK`): dose triggers, strain picker, live meters and time skip. */
function SubstancesSection() {
  const [strain, setStrain] = useState<Strain>("hybrid");
  const meters = getMeters();
  const count = dosesOnboard();

  return (
    <Section
      title="Substances (18+)"
      count={count}
      right={
        <div className="dp-row" style={{ gap: 4 }}>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              skipAhead(60);
              patch({});
            }}
          >
            +1 min
          </button>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              clearDoses();
              patch({});
            }}
          >
            Clear
          </button>
        </div>
      }
    >
      <label className="dp-field">
        <span className="dp-label">Weed strain (joint, vape, edible)</span>
        <select
          className="dp-select"
          aria-label="Weed strain"
          value={strain}
          onChange={(e) => {
            const next = STRAINS.find((s) => s === e.target.value);
            if (next) setStrain(next);
          }}
        >
          {STRAINS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>

      <div className="dp-grid-3">
        {DOSE_IDS.map((dose) => (
          <button
            key={dose}
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              take(dose, DOSES[dose].substance === "high" ? strain : undefined);
              patch({});
            }}
          >
            {dose}
          </button>
        ))}
      </div>

      <div className="dp-card" style={{ gap: 4 }}>
        {SUBSTANCES.map((id) => {
          const m = meters[id];
          const pct = Math.round(m.level * 100);
          return (
            <div
              key={id}
              style={{
                display: "grid",
                gridTemplateColumns: "58px minmax(0, 1fr) 74px",
                alignItems: "center",
                gap: 6,
                fontSize: 10.5,
              }}
            >
              <span className="dp-label">{id}</span>
              <div
                style={{
                  height: 5,
                  borderRadius: 999,
                  background: "rgba(255, 255, 255, 0.1)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${pct}%`,
                    height: "100%",
                    borderRadius: 999,
                    background: "var(--dp-accent)",
                  }}
                />
              </div>
              <span
                className="dp-mono dp-muted"
                style={{ textAlign: "right", fontSize: 10 }}
              >
                {pct}%{m.phase ? ` ${m.phase}` : ""}
              </span>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/** Coins, reactions, save inspection and panel preferences. */
function PlayerSection({
  coins,
  save,
  onCoins,
}: {
  coins: number;
  save: unknown;
  onCoins: (n: number) => void;
}) {
  const { walkSpeed, opacity } = useDev();
  const speedLabel = `${walkSpeed.toFixed(2).replace(/\.?0+$/, "")}×`;
  return (
    <>
      <Section title="Movement">
        <SliderRow
          label="Walk speed"
          min={MIN_WALK_SPEED}
          max={MAX_WALK_SPEED}
          step={0.25}
          value={walkSpeed}
          display={speedLabel}
          onChange={(v) => patch({ walkSpeed: v })}
        />
        <div className="dp-row" style={{ gap: 4 }}>
          {WALK_SPEED_PRESETS.map((speed) => (
            <button
              key={speed}
              type="button"
              className="dp-btn dp-btn-sm"
              data-active={walkSpeed === speed}
              onClick={() => patch({ walkSpeed: speed })}
            >
              {speed}×
            </button>
          ))}
        </div>
      </Section>

      <Section title="Coins & save">
        <div className="dp-row" style={{ justifyContent: "space-between" }}>
          <span>
            Balance:{" "}
            <strong className="dp-mono" style={{ color: "var(--dp-accent)" }}>
              {coins.toLocaleString()}
            </strong>{" "}
            <span className="dp-muted">coins</span>
          </span>
        </div>
        <div className="dp-row">
          <button type="button" className="dp-btn" onClick={() => onCoins(100)}>
            +100
          </button>
          <button
            type="button"
            className="dp-btn"
            onClick={() => onCoins(1000)}
          >
            +1,000
          </button>
          <button
            type="button"
            className="dp-btn"
            onClick={() => onCoins(5000)}
          >
            +5,000
          </button>
        </div>
        <div className="dp-row">
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => {
              Object.assign(window, { $save: save });
              console.log("[dev] $save =", save);
            }}
          >
            Log $save
          </button>
          <CopyButton
            label="Copy save JSON"
            getText={() => JSON.stringify(save, null, 2)}
          />
        </div>
      </Section>

      <Section title="Reactions">
        <div className="dp-grid-3">
          {REACTION_IDS.map((id) => (
            <button
              key={id}
              type="button"
              className="dp-btn dp-btn-sm"
              onClick={() => react(id)}
            >
              {id}
            </button>
          ))}
        </div>
      </Section>

      <ColdSection />

      {ADULT_OK && <SubstancesSection />}

      <PlayerExtras coins={coins} onCoins={onCoins} />

      <Section title="Panel">
        <SliderRow
          label="Opacity"
          min={MIN_PANEL_OPACITY}
          max={MAX_PANEL_OPACITY}
          step={0.05}
          value={opacity}
          display={`${Math.round(opacity * 100)}%`}
          onChange={(v) => patch({ opacity: v })}
        />
        <div className="dp-row">
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => resetPrefs()}
          >
            Reset panel layout & switches
          </button>
        </div>
      </Section>
    </>
  );
}

/** Runtime overview camera override controls: type six numbers, pin the current view, or clear. Leaving the field applies it, and text that does not parse clears the override. */
function CamOverrideControl() {
  const [override, setOverride] = useState(() => getCamOverride());
  const [text, setText] = useState(() => formatCamOverride(override));

  useEffect(() => {
    return subscribeCamOverride((shot) => {
      setOverride(shot);
      setText(formatCamOverride(shot));
    });
  }, []);

  const currentCamString = () => {
    if (text.trim()) return text.trim();
    const camera = canvas.camera();
    if (!camera) return "";
    const eye = camera.position;
    const look = canvas.lookTarget() ?? new THREE.Vector3(0, 0, 0);
    return [eye.x, eye.y, eye.z, look.x, look.y, look.z]
      .map((n) => n.toFixed(2))
      .join(",");
  };

  const pinCurrent = () => {
    const camera = canvas.camera();
    if (!camera) return;
    const eye = camera.position;
    const look = canvas.lookTarget() ?? new THREE.Vector3(0, 0, 0);
    setCamOverride({ eye, look });
  };

  const submit = () => {
    if (!text.trim()) {
      clearCamOverride();
    } else {
      setCamOverride(text);
    }
  };

  return (
    <div className="dp-field">
      <span className="dp-label">Camera override (ex,ey,ez,lx,ly,lz)</span>
      <div className="dp-row" style={{ flexWrap: "nowrap" }}>
        <input
          className="dp-input dp-mono"
          value={text}
          placeholder="ex,ey,ez,lx,ly,lz"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
          onBlur={submit}
        />
        <button
          type="button"
          className="dp-btn dp-btn-sm"
          onClick={pinCurrent}
          title="Pin current camera framing"
        >
          Pin
        </button>
        {override && (
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => clearCamOverride()}
            title="Clear camera override"
          >
            Clear
          </button>
        )}
      </div>
      <div className="dp-row">
        <CopyButton
          label="Copy ?cam="
          getText={() => {
            const cam = currentCamString();
            return cam ? `cam=${cam}` : "";
          }}
        />
      </div>
    </div>
  );
}

/**
 * The panel. `onGo` travels to a room, `onGame` opens a minigame, `save` is
 * shown and dumped, and `onCoins` adds coins. Renders nothing while closed.
 * The command palette is only mounted while the panel is not minimized.
 */
export function DevPanel({
  room,
  onGo,
  onGame,
  save,
  onCoins,
}: {
  /** The room the player is in now (the URL's `?room=` only holds the boot room). */
  room: RoomId;
  onGo: (room: RoomId) => void;
  onGame: (game: MinigameId) => void;
  /** The player's save, for showing and dumping; edits go through onCoins. */
  save: { coins: number };
  onCoins: (n: number) => void;
}) {
  const s = useDev();
  // read at click time by the Go tab, bookmarks and the share URL
  useEffect(() => setDevRoom(room), [room]);
  const drag = useDrag();
  const resize = useResize();
  const [paletteOpen, setPaletteOpen] = useState(false);
  useSyncExternalStore(subscribeNetLog, netLogVersion);
  // the Net tab appears once any online frame has been logged
  const hasNet = netCounts().size > 0;

  // "Hide HUD" sets a data attribute on <html> that devPanel.css reacts to
  useEffect(() => {
    const root = document.documentElement;
    if (s.hideHud) {
      root.dataset.devHideHud = "true";
    } else {
      delete root.dataset.devHideHud;
    }
    return () => {
      delete root.dataset.devHideHud;
    };
  }, [s.hideHud]);

  // ` toggles the panel (unless typing in a field); Ctrl or Cmd + K toggles the palette while open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.code === "Backquote" &&
        !isEditableTarget(e.target instanceof HTMLElement ? e.target : null)
      ) {
        patch({ open: !devState().open });
      } else if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        devState().open
      ) {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!s.open) return null;

  const tabs = hasNet
    ? [...BASE_TABS, { id: "net" as const, label: "Net" }]
    : BASE_TABS;
  const activeTab: DevTab = s.tab === "net" && !hasNet ? "go" : s.tab;
  // budgets are the low tier's: 250 draw calls, 600k triangles, 4 real lights
  const fpsStatus = fpsTone(s.fps);
  const callStatus = budgetTone(s.calls, 250, false);
  const triStatus = budgetTone(s.triangles, 600_000, false);
  const lightStatus = budgetTone(s.lights, 4, true);

  const panelStyle: CSSProperties & { "--dp-opacity": string } = {
    ...(drag.at
      ? { left: drag.at[0], top: drag.at[1] }
      : { top: 8, left: "50%", transform: "translateX(-50%)" }),
    ...(!s.minimized && resize.size
      ? { width: resize.size[0], height: resize.size[1] }
      : {}),
    "--dp-opacity": String(s.opacity),
  };

  return (
    <div data-dev-panel data-minimized={s.minimized} style={panelStyle}>
      <div
        className="dp-header"
        onPointerDown={drag.onPointerDown}
        title="Drag to move · ` hides"
      >
        <div className="dp-title">
          <span className="dp-dot" data-tone={fpsStatus} />
          <span>Dev</span>
          {s.minimized && (
            <span className="dp-pill-stat">
              {s.fps} fps · {s.calls} calls · {(s.triangles / 1000).toFixed(0)}k
            </span>
          )}
        </div>
        <div
          className="dp-header-actions"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="dp-icon-btn"
            aria-label="Open command palette"
            title="Command palette (Ctrl+K)"
            onClick={() => setPaletteOpen(true)}
          >
            ⌕
          </button>
          {drag.at && (
            <button
              type="button"
              className="dp-icon-btn"
              title="Re-center panel"
              onClick={() => patch({ at: null })}
            >
              ⌖
            </button>
          )}
          <button
            type="button"
            className="dp-icon-btn"
            aria-label={s.minimized ? "Expand dev panel" : "Minimize dev panel"}
            title={s.minimized ? "Expand" : "Minimize"}
            onClick={() => patch({ minimized: !s.minimized })}
          >
            {s.minimized ? "+" : "–"}
          </button>
          <button
            type="button"
            className="dp-icon-btn"
            aria-label="Close dev panel"
            title="Close (`)"
            onClick={() => patch({ open: false })}
          >
            ×
          </button>
        </div>
      </div>

      {!s.minimized && (
        <>
          <div
            className="dp-stats"
            onPointerDown={drag.onPointerDown}
            title="Drag to move · budgets shown for low tier"
          >
            <div className="dp-stat-grid">
              <div className="dp-stat" data-tone={fpsStatus}>
                <span className="dp-stat-label">FPS</span>
                <span className="dp-stat-value">{s.fps}</span>
              </div>
              <div className="dp-stat" data-tone={callStatus}>
                <span className="dp-stat-label">Calls /250</span>
                <span className="dp-stat-value">{s.calls}</span>
              </div>
              <div className="dp-stat" data-tone={triStatus}>
                <span className="dp-stat-label">Tris /600k</span>
                <span className="dp-stat-value">
                  {(s.triangles / 1000).toFixed(0)}k
                </span>
              </div>
              <div className="dp-stat" data-tone={lightStatus}>
                <span className="dp-stat-label">Lights /4</span>
                <span className="dp-stat-value">{s.lights}</span>
              </div>
            </div>
            <div className="dp-meta-line">
              <span>cam {s.camera || "—"}</span>
              <span>
                {s.geometries} geo · {s.textures} tex · {s.objects} obj
              </span>
            </div>
          </div>

          <nav className="dp-tabs" aria-label="Dev panel sections">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                className="dp-tab"
                data-active={activeTab === t.id}
                onClick={() => patch({ tab: t.id })}
              >
                <span>{t.label}</span>
                {t.id === "scene" && s.selection && (
                  <span className="dp-badge" title="Object selected" />
                )}
              </button>
            ))}
          </nav>

          <div className="dp-body">
            {activeTab === "go" && <GoSection onGo={onGo} onGame={onGame} />}
            {activeTab === "view" && (
              <>
                <Section title="Display & camera">
                  <div className="dp-row">
                    <Toggle name="wireframe" label="Wireframe" />
                    <Toggle name="freeCam" label="Free cam" />
                    <Toggle name="helpers" label="Grid + axes" />
                    <Toggle name="halfRes" label="Half res" />
                    <Toggle name="paused" label="Pause" />
                  </div>
                </Section>
                <ViewExtras />
                <Section title="Camera framing">
                  <CamOverrideControl />
                </Section>
              </>
            )}
            {activeTab === "player" && (
              <PlayerSection coins={save.coins} save={save} onCoins={onCoins} />
            )}
            {activeTab === "render" && <RenderSection />}
            {activeTab === "scene" && (
              <>
                <SceneTree />
                <Inspector />
              </>
            )}
            {activeTab === "audio" && <AudioTab />}
            {activeTab === "net" && <NetLog />}
          </div>
          <div
            className="dp-resize-handle"
            role="separator"
            aria-label="Resize dev panel"
            title="Drag to resize · double-click to reset size"
            onPointerDown={resize.onPointerDown}
            onDoubleClick={() => patch({ size: null })}
          />
        </>
      )}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onGo={onGo}
        onGame={onGame}
        onScreenshot={() => captureScreenshot("viewport")}
      />
    </div>
  );
}
