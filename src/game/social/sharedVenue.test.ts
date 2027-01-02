// Tests for requiredGameVenue: venue-gated shared activity relay messages
// require both players in the matching physical venue, while declines, stops,
// in-progress messages and room-wide activities stay unrestricted.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { encodeBooth } from "../avatar/photoBooth.ts";
import { DEFAULT_BODY } from "../avatar/body.ts";
import { encodePair } from "../dance/together.ts";
import { encodeDuet } from "../karaoke/karaokeDuet.ts";
import { encodeCook } from "../minigames/cookOff.ts";
import { encodeRace } from "../speedway/friendRace.ts";
import { encodeRide } from "../travel/passenger.ts";
import { encodeParty } from "./party.ts";
import { requiredGameVenue } from "./sharedVenue.ts";

describe("requiredGameVenue", () => {
  test("gates duet initiation and acceptance to karaoke, not declines or scores", () => {
    assert.equal(
      requiredGameVenue(encodeDuet({ k: "duet-ask", song: "saints" })),
      "karaoke",
    );
    assert.equal(requiredGameVenue(encodeDuet({ k: "duet-yes" })), "karaoke");
    assert.equal(requiredGameVenue(encodeDuet({ k: "duet-no" })), null);
    assert.equal(
      requiredGameVenue(encodeDuet({ k: "duet-done", score: 10 })),
      null,
    );
  });

  test("gates 18+ paired emotes to green-haze and leaves normal emotes open", () => {
    assert.equal(
      requiredGameVenue(encodePair({ k: "pair-invite", e: "pass-joint" })),
      "green-haze",
    );
    assert.equal(
      requiredGameVenue(encodePair({ k: "pair-accept", e: "pass-joint" })),
      "green-haze",
    );
    assert.equal(
      requiredGameVenue(encodePair({ k: "pair-invite", e: "hug" })),
      null,
    );
    assert.equal(
      requiredGameVenue(encodePair({ k: "pair-accept", e: "hug" })),
      null,
    );
    assert.equal(requiredGameVenue(encodePair({ k: "pair-stop" })), null);
  });

  test("gates fight, gallery, speedway race, photo booth and ride handshakes", () => {
    assert.equal(
      requiredGameVenue(JSON.stringify({ k: "fight-invite", bout: "b1" })),
      "boxing-gym",
    );
    assert.equal(
      requiredGameVenue(JSON.stringify({ k: "fight-accept", bout: "b1" })),
      "boxing-gym",
    );
    assert.equal(
      requiredGameVenue(JSON.stringify({ k: "fight-stop", bout: "b1" })),
      null,
    );
    assert.equal(
      requiredGameVenue(
        JSON.stringify({
          k: "fight-move",
          bout: "b1",
          n: 0,
          at: 10,
          move: "jab",
          inRange: true,
        }),
      ),
      null,
    );

    assert.equal(
      requiredGameVenue(JSON.stringify({ k: "gp", s: 0 })),
      "gallery",
    );

    assert.equal(
      requiredGameVenue(encodeRace({ k: "race-ask", track: "neon-oval" })),
      "speedway",
    );
    assert.equal(requiredGameVenue(encodeRace({ k: "race-yes" })), "speedway");
    assert.equal(
      requiredGameVenue(
        encodeRace({ k: "race-go", track: "neon-oval", startAt: 1000 }),
      ),
      "speedway",
    );
    assert.equal(requiredGameVenue(encodeRace({ k: "race-no" })), null);
    assert.equal(
      requiredGameVenue(encodeRace({ k: "race-done", ms: 5000 })),
      null,
    );

    assert.equal(
      requiredGameVenue(
        encodeBooth({ k: "booth-invite", id: "s1", body: DEFAULT_BODY }),
      ),
      "amusement-park",
    );
    assert.equal(
      requiredGameVenue(
        encodeBooth({ k: "booth-accept", id: "s1", body: DEFAULT_BODY }),
      ),
      "amusement-park",
    );
    assert.equal(
      requiredGameVenue(encodeBooth({ k: "booth-cancel", id: "s1" })),
      null,
    );

    assert.equal(requiredGameVenue(encodeRide({ k: "ride-offer" })), "city");
    assert.equal(requiredGameVenue(encodeRide({ k: "ride-accept" })), "city");
    assert.equal(requiredGameVenue(encodeRide({ k: "ride-stop" })), null);
  });

  test("leaves room-wide invites and unknown payloads unrestricted", () => {
    assert.equal(
      requiredGameVenue(encodeCook({ k: "cook-invite", seed: 42 })),
      null,
    );
    assert.equal(requiredGameVenue(encodeParty({ k: "party-invite" })), null);
    assert.equal(requiredGameVenue('{"k":"draw"}'), null);
    assert.equal(requiredGameVenue("not-json"), null);
  });
});
