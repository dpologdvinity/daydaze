// The field journal and binocular shutter. Spatial evidence is sampled from the
// live doll at capture completion; the ordinary camera files the actual image.
import { useState } from "react";
import {
  BIRDS,
  BIRD_SITES,
  birdAvailable,
  captureBird,
  type BirdContext,
  type BirdJournal,
  type BirdSite,
} from "../../../../game/hobbies/birdwatching.ts";
import { Panel } from "../../../ui/kit/index.ts";
import { playerSpot } from "../../../world/playerSpot.ts";
import {
  cityHour,
  readWeather,
  useCityHour,
  useCityWeather,
} from "../../../city/weather/daylight.ts";
import { takePhoto } from "../../../world/photoRequest.ts";
import { playBirdCall } from "../../../../audio/birdCalls.ts";

/** Read the same city clock, weather and facing used by the scenery and Safari. */
export function birdContext(site: BirdSite): BirdContext {
  const weather = readWeather();
  return {
    site,
    from: [playerSpot.x, playerSpot.z],
    yaw: playerSpot.yaw,
    hour: cityHour(),
    rain: weather.kind === "snow" ? 0 : weather.rain,
  };
}

export function BirdwatchingPanel({
  site,
  journal = [],
  account,
  ready = true,
  onCapture,
}: {
  site: BirdSite;
  journal?: BirdJournal;
  account: boolean;
  ready?: boolean;
  onCapture: (shot: BirdContext) => boolean;
}) {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState("");
  const hour = useCityHour();
  const weather = useCityWeather();
  const rain = weather.kind === "snow" ? 0 : weather.rain;
  if (!open)
    return (
      <Panel title="Birdwatching" className="home-panel">
        <button
          type="button"
          className="game-main"
          onClick={() => setOpen(true)}
        >
          Open field journal · {journal.length}/{BIRDS.length}
        </button>
      </Panel>
    );
  return (
    <Panel
      title="Birdwatching field journal"
      aria-label="Birdwatching field journal"
      className="home-panel"
      onClose={() => setOpen(false)}
      closeLabel="Close field journal"
    >
      <p className="game-call">
        {BIRD_SITES[site]} · {journal.length}/{BIRDS.length} species
        photographed
      </p>
      <p>
        Walk near a perch, face the bird, then take a photo. Birds return during
        their daily windows.{" "}
        {account
          ? "Your sightings are saved to your account."
          : "First photos earn 15 Fame XP."}
      </p>
      {!ready && <p>Loading your field journal…</p>}
      <button
        type="button"
        className="game-main"
        disabled={!ready}
        onClick={() => {
          const shot = birdContext(site);
          const bird = captureBird(journal, shot).bird;
          if (!bird) {
            setLast(
              "No bird in frame. Move closer and face a bird in its active window.",
            );
            return;
          }
          takePhoto(
            BIRD_SITES[site],
            {
              room: site === "park" ? "city" : site,
              district: "uptown",
              hour: shot.hour,
              rain: shot.rain,
            },
            (_context, view) => {
              const actual = birdContext(site);
              const captured = captureBird(journal, actual).bird;
              if (
                !captured ||
                !view.visible(
                  [
                    captured.at[0],
                    captured.height + captured.size * 0.45,
                    captured.at[1],
                  ],
                  `field-bird-${captured.id}`,
                )
              ) {
                setLast(
                  "The bird was outside your camera view. Turn the camera toward the bird.",
                );
                return;
              }
              if (!onCapture(actual)) {
                setLast(
                  "Field journal is unavailable. Try again when your player is ready.",
                );
                return;
              }
              setLast(
                `Photographed ${captured.label}! ${journal.some((entry) => entry.id === captured.id) ? "A repeat sighting for your journal." : "New field journal entry."}`,
              );
            },
          );
        }}
      >
        Take bird photo
      </button>
      <button
        type="button"
        onClick={() => {
          const bird = captureBird(journal, birdContext(site)).bird;
          if (!bird) {
            setLast("Get closer and face a bird to hear its call.");
            return;
          }
          playBirdCall(bird.id);
          setLast(`${bird.label}: ${bird.call}`);
        }}
      >
        Listen to bird call
      </button>
      <p role="status" style={{ margin: 0 }}>
        {last}
      </p>
      <ul
        className="game-list"
        style={{ maxHeight: "38vh", overflowY: "auto", paddingLeft: "1.2rem" }}
      >
        {[
          ...BIRDS.filter((bird) => bird.site === site),
          ...BIRDS.filter((bird) => bird.site !== site),
        ].map((bird) => (
          <li key={bird.id}>
            <strong>{bird.label}</strong> —{" "}
            {journal.some((entry) => entry.id === bird.id)
              ? "Photographed"
              : bird.site === site && birdAvailable(bird, hour, rain)
                ? "Active here now"
                : "Unrecorded"}
            <p>
              {BIRD_SITES[bird.site]}: {bird.clue}
            </p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
