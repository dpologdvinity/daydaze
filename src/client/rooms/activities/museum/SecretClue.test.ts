// Mount the physical clue props without WebGL: position, conditional geometry
// and the real R3F click callback agree with the saved chain.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { act, mountR3f } from "../../../testing/mountR3f.test.ts";
import { SecretClue } from "./SecretClue.tsx";
import { secretDesk } from "./secretJournal.ts";
import { SECRET_CHAINS } from "../../../../game/hobbies/secretChains.ts";
import type { Vec2 } from "../../../../game/core/walk.ts";

test("only the current physical clue is drawn and the lantern is distinct", async (t) => {
  secretDesk.set({ journal: undefined });
  const clicks: Vec2[] = [];
  const onPick = (point: Vec2) => clicks.push(point);
  const mounted = await mountR3f(
    createElement(SecretClue, { venue: "museum", onPick }),
  );
  t.after(async () => {
    await mounted.unmount();
    secretDesk.set({ journal: undefined });
  });
  const group = mounted.scene.getObjectByName("secret-clue-lantern");
  assert.ok(group);
  const first = SECRET_CHAINS.lantern.stops[0];
  assert.deepEqual(group.position.toArray(), [first.at[0], 0, first.at[1]]);
  assert.equal(group.children.length, 3);
  const instance: unknown = Reflect.get(group, "__r3f");
  assert.ok(instance && typeof instance === "object");
  const handlers: unknown = Reflect.get(instance, "handlers");
  assert.ok(handlers && typeof handlers === "object");
  const click: unknown = Reflect.get(handlers, "onClick");
  assert.equal(typeof click, "function");
  if (typeof click !== "function") throw new Error("no clue click handler");
  let stopped = 0;
  const stopPropagation = () => {
    stopped++;
  };
  Reflect.apply(click, undefined, [
    { point: { x: 2, z: 4 }, delta: 10, stopPropagation },
  ]);
  Reflect.apply(click, undefined, [
    { point: { x: 2, z: 4 }, delta: 0, stopPropagation },
  ]);
  assert.deepEqual(clicks, [[2, 4]]);
  assert.equal(stopped, 1);
  await act(async () =>
    secretDesk.set({ journal: { steps: { lantern: 1 }, keepsakes: [] } }),
  );
  assert.equal(mounted.scene.getObjectByName("secret-clue-lantern"), undefined);
  await mounted.render(
    createElement(SecretClue, { venue: "aquarium", onPick }),
  );
  await act(async () =>
    secretDesk.set({ journal: { steps: { lantern: 3 }, keepsakes: [] } }),
  );
  const lantern = mounted.scene.getObjectByName("secret-clue-lantern");
  assert.ok(lantern);
  const final = SECRET_CHAINS.lantern.stops[3];
  assert.deepEqual(lantern.position.toArray(), [final.at[0], 0, final.at[1]]);
  assert.equal(lantern.children.length, 4);
  await act(async () =>
    secretDesk.set({
      journal: {
        steps: { lantern: 4 },
        keepsakes: [SECRET_CHAINS.lantern.reward],
      },
    }),
  );
  assert.equal(mounted.scene.getObjectByName("secret-clue-lantern"), undefined);
});
