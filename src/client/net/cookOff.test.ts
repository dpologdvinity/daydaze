// Online cook-off invitations honor kitchen hours at the moment of admission.
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCook, type CookMessage } from "../../game/minigames/cookOff.ts";
import { setDevHour } from "../city/weather/daylight.ts";
import { askToCook, answerCook, cookOff } from "./cookOff.ts";

test("closed kitchens decline new cook-off invites and acceptances", (t) => {
  t.after(() => {
    setDevHour(null);
    cookOff.set({ invite: null, asked: null, match: null, note: "" });
  });
  const sent: CookMessage[] = [];
  const relay = {
    sendGame(_to: string, data: string) {
      const message = parseCook(data);
      if (message) sent.push(message);
      return true;
    },
  };

  setDevHour(22.9);
  askToCook("rival", "Rival", relay);
  assert.equal(cookOff.get().asked?.id, "rival");
  assert.equal(sent[0]?.k, "cook-invite");
  cookOff.set({
    asked: null,
    invite: { id: "rival", name: "Rival", seed: 42 },
  });

  setDevHour(23);
  askToCook("another", "Another", relay);
  assert.equal(cookOff.get().asked, null);
  assert.equal(sent.length, 1);
  answerCook(true, relay);
  assert.equal(cookOff.get().match, null);
  assert.equal(cookOff.get().invite, null);
  assert.deepEqual(sent[1], { k: "cook-stop" });

  setDevHour(11);
  cookOff.set({ invite: { id: "rival", name: "Rival", seed: 43 } });
  answerCook(true, relay);
  assert.equal(cookOff.get().match?.seed, 43);
  assert.deepEqual(sent[2], { k: "cook-accept", seed: 43 });
});
