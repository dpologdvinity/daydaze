// Extra Go / World controls for the dev panel: recent jumps, named
// bookmarks, shareable URL builder, time scale, season date preview, and city
// schedule overrides (farmers market, band shell, El train). Development only.
import { useState, useSyncExternalStore } from "react";
import { isRoomId, type RoomId } from "../../../game/rooms.ts";
import {
  getDevBandSeconds,
  setDevBandSeconds,
  subscribeDevBand,
} from "../../city/events/BandShell.tsx";
import {
  cityHour,
  setDevHour,
  setDevWeather,
} from "../../city/weather/daylight.ts";
import {
  getDevElFrozen,
  getDevElSpeed,
  setDevElFrozen,
  setDevElSpeed,
  subscribeDevEl,
} from "../../city/traffic/elLayout.ts";
import {
  getDevMarketOpen,
  setDevMarketOpen,
  subscribeDevMarket,
} from "../../city/events/FarmersMarket.tsx";
import {
  getDevDate,
  getDevFestivalTime,
  readCityDateSnapshot,
  setDevDate,
  setDevFestivalTime,
  subscribeDevDate,
} from "../../city/weather/season.ts";
import {
  getTimeScale,
  setDevTimeScale,
  subscribeTimeScale,
} from "../../timeScale.ts";
import { formatCamOverride, getCamOverride } from "../camOverride.ts";
import {
  MAX_TIME_SCALE,
  MIN_TIME_SCALE,
  SEASON_PRESETS,
  TIME_SCALE_PRESETS,
  addBookmark,
  buildShareUrl,
  clampTimeScale,
  isValidIsoDate,
  loadBookmarks,
  parsePlayerPos,
  removeBookmark,
  saveBookmarks,
  type DevBookmark,
  type RecentJump,
} from "./goHistory.ts";
import {
  actions,
  canvas,
  getDevRoom,
  goAndTeleport,
  patch,
  useDev,
} from "./store.ts";
import { parseSecondsInput } from "./format.ts";
import { CopyButton, Section, SliderRow, formatHour } from "./widgets.tsx";

/** One-tap El train speed multipliers (1 = the normal schedule). */
const EL_SPEED_PRESETS = [1, 5, 10] as const;
/** One-tap band shell override lengths, in seconds (0 = off). */
const BAND_PRESETS = [0, 30, 90] as const;

/** The full URL that recreates the current state (position, hour, weather, camera, time scale, date) from the live pose when available. */
function buildCurrentShareUrl(
  player: string,
  playerYaw: number,
  devHour: number | null,
  devWeather: string | null,
  timescale: number,
  date: string | null,
): string {
  const live = canvas.playerPose();
  const parsedPos = parsePlayerPos(live?.pos ?? player);
  const cam = formatCamOverride(getCamOverride());
  return buildShareUrl(
    {
      room: getDevRoom(),
      ...(parsedPos ? { x: parsedPos.x, z: parsedPos.z } : {}),
      yaw: live?.yaw ?? playerYaw,
      hour: devHour ?? cityHour(),
      weather: devWeather,
      cam: cam || null,
      timescale,
      date,
    },
    location.href,
  );
}

/**
 * The Go tab's extras: recent jumps, bookmarks (saved in localStorage), the
 * time scale, the season date and the city schedule overrides. `onGo` travels
 * to a room, and `onJumpRecent` replays a recent jump.
 */
export function GoExtras({
  onGo,
  recentJumps,
  onJumpRecent,
}: {
  onGo: (room: RoomId) => void;
  recentJumps: readonly RecentJump[];
  onJumpRecent: (jump: RecentJump) => void;
}) {
  const { player, playerYaw, devHour, devWeather } = useDev();
  const [bookmarks, setBookmarks] = useState<DevBookmark[]>(loadBookmarks);
  const [bookmarkName, setBookmarkName] = useState("");
  const [dateInput, setDateInput] = useState(() => getDevDate() ?? "");
  const [bandInput, setBandInput] = useState(() => {
    const cur = getDevBandSeconds();
    return cur === null ? "30" : String(cur);
  });

  const timeScale = useSyncExternalStore(subscribeTimeScale, getTimeScale);
  const devDate = useSyncExternalStore(subscribeDevDate, getDevDate);
  const festivalTime = useSyncExternalStore(
    subscribeDevDate,
    getDevFestivalTime,
  );
  const marketOpen = useSyncExternalStore(subscribeDevMarket, getDevMarketOpen);
  const bandSeconds = useSyncExternalStore(subscribeDevBand, getDevBandSeconds);
  const elSpeed = useSyncExternalStore(subscribeDevEl, getDevElSpeed);
  const elFrozen = useSyncExternalStore(subscribeDevEl, getDevElFrozen);

  // update the list in state and in storage together
  const persistBookmarks = (next: DevBookmark[]) => {
    setBookmarks(next);
    saveBookmarks(next);
  };

  // saves where she stands now (live pose), with the dev hour and weather
  const saveCurrentBookmark = () => {
    const live = canvas.playerPose();
    const pos = parsePlayerPos(live?.pos ?? player) ?? { x: 0, z: 0 };
    const cam = formatCamOverride(getCamOverride());
    persistBookmarks(
      addBookmark(bookmarks, {
        name: bookmarkName,
        room: getDevRoom(),
        x: pos.x,
        z: pos.z,
        yaw: live?.yaw ?? playerYaw,
        hour: devHour,
        weather: devWeather,
        cam,
      }),
    );
    setBookmarkName("");
  };

  // travels to the bookmark's room (if it differs), teleports to its spot and
  // restores its dev hour and weather (only known weather names are applied)
  const jumpToBookmark = (bm: DevBookmark) => {
    if (isRoomId(bm.room)) {
      goAndTeleport(bm.room, bm.x, bm.z, bm.yaw, onGo);
    } else {
      actions.teleportTo?.(bm.x, bm.z, bm.yaw);
    }
    if (bm.hour !== null) {
      patch({ devHour: bm.hour });
      setDevHour(bm.hour);
    }
    if (
      bm.weather === "clear" ||
      bm.weather === "rain" ||
      bm.weather === "storm" ||
      bm.weather === "snow"
    ) {
      patch({ devWeather: bm.weather });
      setDevWeather(bm.weather);
    }
  };

  return (
    <>
      {recentJumps.length > 0 && (
        <Section title="Recent jumps" count={recentJumps.length}>
          <div className="dp-row" style={{ gap: 4 }}>
            {recentJumps.map((jump) => (
              <button
                key={`${jump.room}-${jump.label}-${jump.at}`}
                type="button"
                className="dp-btn dp-btn-sm"
                title={
                  jump.x !== undefined && jump.z !== undefined
                    ? `${jump.room} (${Math.round(jump.x)}, ${Math.round(jump.z)})`
                    : jump.room
                }
                onClick={() => onJumpRecent(jump)}
              >
                {jump.label}
              </button>
            ))}
          </div>
        </Section>
      )}

      <Section title="Bookmarks" count={bookmarks.length}>
        <div className="dp-row" style={{ flexWrap: "nowrap", gap: 4 }}>
          <input
            type="text"
            className="dp-input"
            aria-label="Bookmark name"
            placeholder="Bookmark name…"
            value={bookmarkName}
            onChange={(e) => setBookmarkName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveCurrentBookmark();
            }}
          />
          <button
            type="button"
            className="dp-btn dp-btn-sm dp-btn-accent"
            onClick={saveCurrentBookmark}
          >
            Save
          </button>
          <CopyButton
            label="Share URL"
            title="Copy full shareable URL for current state"
            getText={() =>
              buildCurrentShareUrl(
                player,
                playerYaw,
                devHour,
                devWeather,
                timeScale,
                devDate,
              )
            }
          />
        </div>
        {bookmarks.length > 0 && (
          <div className="dp-col" style={{ gap: 4 }}>
            {bookmarks.map((bm) => (
              <div
                key={bm.id}
                className="dp-row"
                style={{
                  justifyContent: "space-between",
                  flexWrap: "nowrap",
                  gap: 4,
                }}
              >
                <span
                  className="dp-mono"
                  style={{
                    fontSize: 10.5,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                  title={`${bm.room} (${Math.round(bm.x)}, ${Math.round(bm.z)})${bm.hour !== null ? ` · ${formatHour(bm.hour)}` : ""}`}
                >
                  {bm.name}
                </span>
                <div className="dp-row" style={{ gap: 3, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="dp-btn dp-btn-sm"
                    onClick={() => jumpToBookmark(bm)}
                  >
                    Jump
                  </button>
                  <CopyButton
                    label="URL"
                    getText={() =>
                      buildShareUrl(
                        {
                          room: bm.room,
                          x: bm.x,
                          z: bm.z,
                          yaw: bm.yaw,
                          hour: bm.hour,
                          weather: bm.weather,
                          cam: bm.cam || null,
                        },
                        location.href,
                      )
                    }
                  />
                  <button
                    type="button"
                    className="dp-btn dp-btn-sm"
                    aria-label={`Delete bookmark ${bm.name}`}
                    onClick={() =>
                      persistBookmarks(removeBookmark(bookmarks, bm.id))
                    }
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Time scale">
        <SliderRow
          label="Scale"
          min={MIN_TIME_SCALE}
          max={MAX_TIME_SCALE}
          step={0.1}
          value={timeScale}
          display={`${timeScale.toFixed(1)}×`}
          onChange={(v) => setDevTimeScale(clampTimeScale(v))}
        />
        <div className="dp-row" style={{ gap: 4 }}>
          {TIME_SCALE_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className="dp-btn dp-btn-sm"
              data-active={Math.abs(timeScale - preset) < 0.05}
              onClick={() => setDevTimeScale(preset)}
            >
              {preset}×
            </button>
          ))}
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            onClick={() => setDevTimeScale(null)}
          >
            Reset
          </button>
        </div>
      </Section>

      <Section title="Season / date">
        <div className="dp-row" style={{ flexWrap: "nowrap", gap: 4 }}>
          <input
            type="text"
            className="dp-input dp-mono"
            aria-label="Preview date (YYYY-MM-DD)"
            placeholder="YYYY-MM-DD"
            value={dateInput}
            onChange={(e) => {
              const next = e.target.value;
              setDateInput(next);
              if (isValidIsoDate(next)) setDevDate(next);
            }}
          />
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={devDate === null && festivalTime === null}
            title="Reset date and festival time to URL or live clock"
            onClick={() => {
              setDateInput("");
              setDevDate(null);
            }}
          >
            Reset
          </button>
        </div>
        <label className="dp-row" style={{ gap: 4 }}>
          Festival time (New York)
          <input
            type="time"
            className="dp-input dp-mono"
            value={festivalTime ?? ""}
            disabled={readCityDateSnapshot().source === "live"}
            onChange={(e) => setDevFestivalTime(e.target.value || null)}
          />
        </label>
        <div className="dp-row" style={{ gap: 4 }}>
          {SEASON_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              className="dp-btn dp-btn-sm"
              data-active={devDate === p.date}
              onClick={() => {
                setDateInput(p.date);
                setDevDate(p.date);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="City schedules">
        <div className="dp-row" style={{ gap: 4, alignItems: "center" }}>
          <span className="dp-label" style={{ minWidth: 56 }}>
            Market
          </span>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={marketOpen === null}
            onClick={() => setDevMarketOpen(null)}
          >
            Auto
          </button>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={marketOpen === true}
            onClick={() => setDevMarketOpen(true)}
          >
            Open
          </button>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={marketOpen === false}
            onClick={() => setDevMarketOpen(false)}
          >
            Closed
          </button>
        </div>

        <div className="dp-row" style={{ gap: 4, alignItems: "center" }}>
          <span className="dp-label" style={{ minWidth: 56 }}>
            Band
          </span>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={bandSeconds === null}
            onClick={() => setDevBandSeconds(null)}
          >
            Live
          </button>
          {BAND_PRESETS.map((sec) => (
            <button
              key={sec}
              type="button"
              className="dp-btn dp-btn-sm"
              data-active={bandSeconds === sec}
              onClick={() => {
                setBandInput(String(sec));
                setDevBandSeconds(sec);
              }}
            >
              {sec}s
            </button>
          ))}
          <input
            type="number"
            className="dp-input dp-mono"
            aria-label="Band seconds"
            style={{ width: 58 }}
            value={bandInput}
            onChange={(e) => {
              setBandInput(e.target.value);
              setDevBandSeconds(parseSecondsInput(e.target.value));
            }}
          />
        </div>

        <div className="dp-row" style={{ gap: 4, alignItems: "center" }}>
          <span className="dp-label" style={{ minWidth: 56 }}>
            El train
          </span>
          <button
            type="button"
            className="dp-btn dp-btn-sm"
            data-active={elFrozen}
            onClick={() => setDevElFrozen(!elFrozen)}
          >
            {elFrozen ? "Frozen" : "Freeze"}
          </button>
          {EL_SPEED_PRESETS.map((spd) => (
            <button
              key={spd}
              type="button"
              className="dp-btn dp-btn-sm"
              data-active={!elFrozen && (elSpeed ?? 1) === spd}
              onClick={() => {
                setDevElFrozen(false);
                setDevElSpeed(spd === 1 ? null : spd);
              }}
            >
              {spd}×
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}
