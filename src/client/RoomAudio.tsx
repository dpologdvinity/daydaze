// Picks and runs the sound for wherever the player is: a jukebox track in
// venues, an ambience bed in open places, and the click and unlock hooks.
// Mounted once by App.tsx; it renders nothing and drives src/audio/ from the
// current room, time of day and the player's record or car-radio pick.
import { useEffect, useMemo, useRef, useState } from "react";
import { activeTier } from "../game/core/age.ts";
import { eventTrack } from "../game/events/events.ts";
import {
  FESTIVAL_SITES,
  festivalDecor,
  festivalSound,
} from "../game/events/festivals/decor.ts";
import { useCityDateSnapshot } from "./city/weather/season.ts";
import {
  cityFestivalAudio,
  roomFestivalAudio,
  festivalAudioCue,
} from "./city/events/festivalAudio.ts";
import { nightClock } from "./city/events/eventClocks.ts";
import { getSharedAudioBus } from "../audio/audioBus.ts";
import type { TrackId } from "../audio/proceduralJukebox.ts";
import {
  playClick,
  startAmbience,
  unlockAudio,
  type Ambience,
} from "../audio/worldSounds.ts";
import {
  AMBIENCE_IDS,
  ambienceFor,
  filesCover,
  hasMusicBed,
  soundsFor,
  type AmbienceId,
} from "../audio/ambience.ts";
import { submergedView } from "./world/submerged.ts";
import { preloadSounds, setFileAmbience } from "../audio/soundFiles.ts";
import { cityHour } from "./city/weather/daylight.ts";
import type { RoomId } from "../game/rooms.ts";
import { useInPark, useNeighborhood, useVenue } from "./city/here.ts";
import { musicPick } from "./musicPick.ts";
import { carExtras } from "./city/traffic/carExtras.ts";

// The room's default jukebox track. A room missing here has no default music
// (a picked record, club night or file music bed can still play there).
const MUSIC: Partial<Record<RoomId, TrackId>> = {
  "velvet-room": "canopy-lofi",
  "violet-hour": "canopy-lofi",
  pulse: "savanna-nightclub",
  plaza: "canopy-lofi",
  "amusement-park": "carnival-calliope",
  "water-park": "waterhole-twilight",
  "filipino-joint": "canopy-lofi",
  "boba-matcha": "canopy-lofi",
  "ube-bakery": "canopy-lofi",
  precinct: "canopy-lofi",
  "ice-rink": "waterhole-twilight",
  "rooftop-bar": "canopy-lofi",
  "sugar-rush": "sugar-rush-pop",
  warehouse: "warehouse-acid",
  bowling: "savanna-nightclub",
  "arcade-bar": "player-two-chiptune",
  orbit: "savanna-nightclub",
  "la-noche": "la-noche-salsa",
  "mini-golf": "waterhole-twilight",
  dome: "savanna-nightclub",
  "kamayan-hall": "canopy-lofi",
  galleria: "sugar-rush-pop",
  "roller-rink": "roller-disco",
  skatepark: "warehouse-acid",
  gym: "sugar-rush-pop",
  "driving-range": "canopy-lofi",
  marina: "canopy-lofi",
  courtside: "sugar-rush-pop",
  catwalk: "sugar-rush-pop",
  "mermaid-cove": "waterhole-twilight",
  "open-water": "canopy-lofi",
  "reef-dive": "waterhole-twilight",
  "skate-diner": "roller-disco",
  museum: "canopy-lofi",
  salon: "sugar-rush-pop",
  piercing: "warehouse-acid",
  "green-haze": "canopy-lofi",
  "laser-tag": "warehouse-acid",
  market: "canopy-lofi",
  paintball: "warehouse-acid",
  zoo: "canopy-lofi",
  dealership: "sugar-rush-pop",
  "jazz-club": "waterhole-twilight",
  "vinyl-vault": "canopy-lofi",
  "back-room": "waterhole-twilight",
  "tiki-bar": "canopy-lofi",
  "thrift-temple": "roller-disco",
  "espresso-lab": "canopy-lofi",
  "hotel-rooftop": "sugar-rush-pop",
  bookshop: "canopy-lofi",
  patisserie: "roller-disco",
  florist: "canopy-lofi",
  gallery: "canopy-lofi",
  pottery: "canopy-lofi",
  "surf-shack": "sugar-rush-pop",
  "boardwalk-arcade": "player-two-chiptune",
  "drive-in": "roller-disco",
  "wine-bar": "waterhole-twilight",
  "video-store": "player-two-chiptune",
  "halo-halo-cafe": "canopy-lofi",
  "ramen-shop": "canopy-lofi",
  "sushi-bar": "canopy-lofi",
  lune: "waterhole-twilight",
  bistro: "canopy-lofi",
  // a backing track to sing over
  karaoke: "sugar-rush-pop",
};
// The synthesized ambience bed per room, used when no looped sound file covers
// the room (or its files failed to load); rooms not listed get none here.
const AMBIENCE: Partial<Record<RoomId, Ambience>> = {
  aquarium: "aquarium",
  "ice-rink": "rink",
  "haunted-house": "haunted",
  "mini-golf": "beach",
  marina: "beach",
  courtside: "city",
  "mermaid-cove": "beach",
  "open-water": "beach",
  stadium: "city",
  gridiron: "city",
  // the city's hum, thirty floors down
  "rooftop-bar": "city",
};

/**
 * The world's sound: music for the room you're in, an ambience bed for open
 * places (surf on the beach, a hum in the city), a tick on every button,
 * and the master mute. Browsers only start audio from a gesture, so nothing
 * plays until the first tap or key press.
 */
export function RoomAudio({
  room: transportRoom,
  muted,
}: {
  /** The room the player is travelling in; in the city, the venue they stand in wins (useVenue). */
  room: RoomId;
  /** The master mute: silences the shared audio bus. */
  muted: boolean;
}) {
  // walking into a city venue plays that venue's music and sounds (#668)
  const room = useVenue(transportRoom);
  const [unlocked, setUnlocked] = useState(false);
  const neighborhood = useNeighborhood();
  const inPark = useInPark();
  // the city hour (0-24) picks day or night beds; refreshed every 30 s
  const [hour, setHour] = useState(cityHour);
  useEffect(() => {
    const id = window.setInterval(() => setHour(cityHour()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const picked = musicPick.use().track;
  const radio = carExtras.use().station;
  // a record on at the shop or the record player at home wins, and the car
  // radio while you drive in the city
  const pick =
    room === "vinyl-vault" || room === "apartment"
      ? picked
      : room === "city"
        ? radio
        : null;

  // `unlocked` flips true once the AudioContext is running, after a gesture
  useEffect(() => {
    const unlock = () => {
      unlockAudio();
      const ctx = getSharedAudioBus().getContext();
      if (!ctx) return;
      if (ctx.state === "running") setUnlocked(true);
      else
        ctx.addEventListener(
          "statechange",
          () => setUnlocked(ctx.state === "running"),
          { once: true },
        );
    };
    const click = (e: Event) => {
      if (e.target instanceof Element && e.target.closest("button"))
        playClick();
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("click", click);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("click", click);
    };
  }, []);

  useEffect(() => {
    getSharedAudioBus().setMasterMuted(muted);
  }, [muted]);

  // a club night on here plays its own music; check each minute, so a
  // night starting (or ending) while you're in the club switches the track
  const [nightTrack, setNightTrack] = useState(() =>
    eventTrack(room, nightClock()),
  );
  useEffect(() => {
    const check = () => setNightTrack(eventTrack(room, nightClock()));
    check();
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
  }, [room]);

  // An eligible festival locality supplies an optional cue through the same
  // audio owner, so departure/rollover restores the normal room mix.
  const clock = useCityDateSnapshot();
  const cityCue = cityFestivalAudio.use().sound;
  const roomCue = roomFestivalAudio.use();
  const tier = activeTier();
  const cue = useMemo(() => {
    if (room === "city") return festivalAudioCue(cityCue);
    if (transportRoom !== "city")
      return festivalAudioCue(
        roomCue.room === room ? roomCue.sound : undefined,
      );
    if (
      !FESTIVAL_SITES.some(
        (site) =>
          site.sound &&
          site.location.kind === "room" &&
          site.location.room === room,
      )
    )
      return festivalAudioCue(undefined);
    const location = { kind: "room", room } as const;
    return festivalAudioCue(
      festivalSound(festivalDecor(clock, tier, location), location),
    );
  }, [clock, cityCue, roomCue, room, tier, transportRoom]);
  // underwater (open water, dives): the ambience mix muffles to a submerged bed
  const submerged = submergedView.use().on;
  // Files that failed to load fall back to the room's synthesized audio.
  const [failed, setFailed] = useState<ReadonlySet<AmbienceId>>(
    () => new Set(),
  );
  // per-bed target volumes (0 to 1) for the looped sound files here and now
  const festivalTrack = submerged ? undefined : cue.track;
  const fileLevels = ambienceFor(
    room,
    neighborhood,
    hour,
    inPark,
    submerged,
    Boolean(pick ?? nightTrack ?? festivalTrack),
  );
  if (!submerged && cue.bed && cue.gain !== undefined)
    fileLevels[cue.bed] = Math.max(fileLevels[cue.bed] ?? 0, cue.gain);
  // true when a looped file already supplies the room's music
  const hasBed = hasMusicBed(fileLevels, failed);
  // the synthesizer loads with the first unlock, not with the first paint
  useEffect(() => {
    if (!unlocked) return;
    let live = true;
    void import("../audio/proceduralJukebox.ts").then(
      ({ getSharedJukeboxController }) => {
        if (!live) return;
        const jukebox = getSharedJukeboxController();
        // music sits under the room, not over it
        jukebox.setMusicVolume(0.35);
        // a file music bed stands in for the room's default track
        const track =
          pick ??
          nightTrack ??
          festivalTrack ??
          (hasBed ? undefined : MUSIC[room]);
        if (track) {
          if (jukebox.getCurrentTrack() !== track || !jukebox.isPlaying())
            jukebox.playTrack(track);
        } else jukebox.stopTrack();
      },
      // a failed download leaves the room without music, not without a game
      (error: unknown) => console.warn("Room music failed to load", error),
    );
    return () => {
      live = false;
    };
  }, [room, unlocked, pick, nightTrack, festivalTrack, hasBed]);

  // fileLevels is a new object every render; the string key (and the ref it
  // guards) makes the effect below re-run only when a level really changes
  const levelsKey = AMBIENCE_IDS.map((id) =>
    (fileLevels[id] ?? 0).toFixed(3),
  ).join();
  const levelsRef = useRef(fileLevels);
  const keyRef = useRef(levelsKey);
  if (keyRef.current !== levelsKey) {
    keyRef.current = levelsKey;
    levelsRef.current = fileLevels;
  }
  useEffect(() => {
    if (!unlocked) return;
    let live = true;
    void setFileAmbience(levelsRef.current).then((gone) => {
      // the set only grows: a new size is news, the same size is not
      if (live) setFailed((was) => (gone.size === was.size ? was : gone));
    });
    return () => {
      live = false;
    };
  }, [unlocked, levelsKey]);
  // the one-shots this place will want, fetched ahead (after the first gesture)
  useEffect(() => {
    if (unlocked) preloadSounds(soundsFor(room, activeTier()));
  }, [unlocked, room]);
  useEffect(
    () => () => {
      void setFileAmbience({});
    },
    [],
  );
  // the synthesized bed fills in only where no loaded file covers the room
  const bed: Ambience | null = filesCover(fileLevels, failed)
    ? null
    : (AMBIENCE[room] ?? null);
  useEffect(() => {
    if (!unlocked || !bed) return;
    return startAmbience(bed);
  }, [bed, unlocked]);

  return null;
}
