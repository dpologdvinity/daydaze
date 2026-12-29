// Room-jump buttons for testing, mounted only with `?debug=1` (lazy-loaded by
// `App.tsx`, which travels to the room's spawn). Playwright tests use them to
// reach a room without walking. Also holds dev shortcuts for the drink and dose
// effects and a time skip. Styled by `.debug` in `../styles/base.css`; the
// dev tools are described in `docs/guides/dev-tools.md`.
import { useState } from "react";
import type { RoomId } from "../../../game/rooms.ts";
import { drink, passTime } from "../../effects/drunk.ts";
import { clearDoses, skipAhead, take } from "../../effects/high.ts";
import {
  DOSES,
  STRAINS,
  isDose,
  type Strain,
} from "../../../game/effects/substances.ts";
import { WEED_DOSES } from "../../../game/economy/inventory.ts";
import { ADULT_OK } from "../../adult.ts";

/** Every dose id, for the debug dose buttons (shown only when `ADULT_OK`). */
const DOSE_IDS = Object.keys(DOSES).filter(isDose);

/** Room jumps for testing, shown only with `?debug=1`. `onGo` travels to the room. */
export function DebugPanel({ onGo }: { onGo: (room: RoomId) => void }) {
  // Strain used by the weed-dose debug buttons ("hybrid" until changed).
  const [strain, setStrain] = useState<Strain>("hybrid");
  return (
    <nav className="debug" aria-label="Debug">
      <button type="button" onClick={() => onGo("plaza")}>
        Go to Plaza
      </button>
      <button type="button" onClick={() => onGo("velvet-room")}>
        Go to Velvet Room
      </button>
      <button type="button" onClick={() => onGo("pulse")}>
        Go to Pulse
      </button>
      <button type="button" onClick={() => onGo("violet-hour")}>
        Go to Violet Hour
      </button>
      <button type="button" onClick={() => onGo("gridiron")}>
        Go to the Gridiron
      </button>
      <button type="button" onClick={() => onGo("driving-range")}>
        Go to the Driving Range
      </button>
      <button type="button" onClick={() => onGo("mermaid-cove")}>
        Go to Mermaid Cove
      </button>
      <button type="button" onClick={() => onGo("video-store")}>
        Go to Rewind Video
      </button>
      <button type="button" onClick={() => onGo("back-room")}>
        Go to the Back Room
      </button>
      <button type="button" onClick={() => onGo("wine-bar")}>
        Go to Cellar 214
      </button>
      <button type="button" onClick={() => onGo("drive-in")}>
        Go to the Starlite Drive-In
      </button>
      <button type="button" onClick={() => onGo("boardwalk-arcade")}>
        Go to the Boardwalk Arcade
      </button>
      <button type="button" onClick={() => onGo("surf-shack")}>
        Go to Swell Surf Co.
      </button>
      <button type="button" onClick={() => onGo("pottery")}>
        Clay Day
      </button>
      <button type="button" onClick={() => onGo("gallery")}>
        Go to Gallery 44
      </button>
      <button type="button" onClick={() => onGo("florist")}>
        Go to Petal & Stem
      </button>
      <button type="button" onClick={() => onGo("patisserie")}>
        Go to Sucre
      </button>
      <button type="button" onClick={() => onGo("bookshop")}>
        Go to Dog-Ear Books
      </button>
      <button type="button" onClick={() => onGo("hotel-rooftop")}>
        Go to the Marquise Rooftop
      </button>
      <button type="button" onClick={() => onGo("espresso-lab")}>
        Go to Espresso Lab
      </button>
      <button type="button" onClick={() => onGo("thrift-temple")}>
        Go to Thrift Temple
      </button>
      <button type="button" onClick={() => onGo("tiki-bar")}>
        Go to the Coconut Grove
      </button>
      <button type="button" onClick={() => onGo("vinyl-vault")}>
        Go to Vinyl Vault
      </button>
      <button type="button" onClick={() => onGo("jazz-club")}>
        Go to the Midnight Horn
      </button>
      <button type="button" onClick={() => onGo("dealership")}>
        Go to Daydaze Motors
      </button>
      <button type="button" onClick={() => onGo("zoo")}>
        Go to the Zoo
      </button>
      <button type="button" onClick={() => onGo("farm")}>
        Go to Sunny Acres Farm
      </button>
      <button type="button" onClick={() => onGo("forest")}>
        Go to the Forest Trail
      </button>
      <button type="button" onClick={() => onGo("garden")}>
        Go to Community Garden
      </button>
      <button type="button" onClick={() => onGo("music-studio")}>
        Go to Loft Studios
      </button>
      <button type="button" onClick={() => onGo("paintball")}>
        Go to Splat City
      </button>
      <button type="button" onClick={() => onGo("market")}>
        Go to Skyline Supply
      </button>
      <button type="button" onClick={() => onGo("laser-tag")}>
        Go to Photon Zone
      </button>
      {/* 18+ room: its jump button exists only in an ADULT_OK build. */}
      {ADULT_OK && (
        <button type="button" onClick={() => onGo("green-haze")}>
          Go to Green Haze
        </button>
      )}
      <button type="button" onClick={() => onGo("open-water")}>
        Go to Seaside Swim
      </button>
      <button type="button" onClick={() => onGo("reef-dive")}>
        Go to the Reef
      </button>
      <button type="button" onClick={() => onGo("courtside")}>
        Go to the Courtside Club
      </button>
      <button type="button" onClick={() => onGo("catwalk")}>
        Go to the Catwalk
      </button>
      <button type="button" onClick={() => onGo("marina")}>
        Go to the Marina
      </button>
      <button type="button" onClick={() => onGo("yacht")}>
        Go to the Starlight Yacht
      </button>
      <button type="button" onClick={() => onGo("gym")}>
        Go to the Gym
      </button>
      <button type="button" onClick={() => onGo("skatepark")}>
        Go to the Skatepark
      </button>
      <button type="button" onClick={() => onGo("roller-rink")}>
        Go to the Roller Disco
      </button>
      <button type="button" onClick={() => onGo("galleria")}>
        Go to the Galleria
      </button>
      <button type="button" onClick={() => onGo("kamayan-hall")}>
        Go to Kamayan Hall
      </button>
      <button type="button" onClick={() => onGo("dome")}>
        Go to the Dome
      </button>
      <button type="button" onClick={() => onGo("stadium")}>
        Go to the Stadium
      </button>
      <button type="button" onClick={() => onGo("mini-golf")}>
        Go to Lagoon Links
      </button>
      <button type="button" onClick={() => onGo("la-noche")}>
        Go to La Noche
      </button>
      <button type="button" onClick={() => onGo("orbit")}>
        Go to Orbit 9
      </button>
      <button type="button" onClick={() => onGo("arcade-bar")}>
        Go to Player 2
      </button>
      <button type="button" onClick={() => onGo("bowling")}>
        Go to Glow Bowl
      </button>
      <button type="button" onClick={() => onGo("karaoke")}>
        Go to Karaoke Loft
      </button>
      <button type="button" onClick={() => onGo("warehouse")}>
        Go to Bassline
      </button>
      <button type="button" onClick={() => onGo("sugar-rush")}>
        Go to Sugar Rush
      </button>
      <button type="button" onClick={() => onGo("rooftop-bar")}>
        Go to Skylark
      </button>
      <button type="button" onClick={() => onGo("amusement-park")}>
        Go to Amusement Park
      </button>
      <button type="button" onClick={() => onGo("water-park")}>
        Go to Water Park
      </button>
      <button type="button" onClick={() => onGo("apartment")}>
        Go to Apartment
      </button>
      <button type="button" onClick={() => onGo("jail")}>
        Go to Jail
      </button>
      <button type="button" onClick={() => onGo("city")}>
        Go to City
      </button>
      <button type="button" onClick={() => onGo("speedway")}>
        Go to Speedway
      </button>
      <button type="button" onClick={() => drink("shot")}>
        Debug: add a shot
      </button>
      {/* Dose debug controls (drugs are 18+ only): pick a strain, take or clear doses. */}
      {ADULT_OK && (
        <>
          <label>
            Debug strain (weed doses){" "}
            <select
              value={strain}
              onChange={(e) => {
                // Narrow the string from the DOM to a Strain without a cast.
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
          {DOSE_IDS.map((dose) => (
            <button
              key={dose}
              type="button"
              onClick={() =>
                take(
                  dose,
                  // Only the weed doses take a strain.
                  WEED_DOSES.some((w) => w === dose) ? strain : undefined,
                )
              }
            >
              Debug: take {dose}
            </button>
          ))}
          <button type="button" onClick={clearDoses}>
            Debug: clear doses
          </button>
        </>
      )}
      <button
        type="button"
        onClick={() => {
          // Advance the drinking and every dose curve by 60 seconds.
          passTime(60);
          skipAhead(60);
        }}
      >
        Debug: a minute later
      </button>
    </nav>
  );
}
