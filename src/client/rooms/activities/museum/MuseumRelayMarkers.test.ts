// Exercise the room's assigned marker, actual world walk target and cleanup
// through the R3F scene graph without a WebGL renderer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { Color, Mesh, MeshBasicMaterial } from "three";
import { act, mountR3f } from "../../../testing/mountR3f.test.ts";
import { createPlayer } from "../../../world/PlayerController.tsx";
import { relayScene } from "../../../net/museumRelay.ts";
import { MuseumRelayMarkers } from "./MuseumRelayMarkers.tsx";
import { look, tour } from "./tour.ts";
import type { Vec2 } from "../../../../game/core/walk.ts";

test("the embedded marker walks to its real checkpoint and releases on completion or unmount", async (t) => {
  const player = createPlayer({ position: [-262, 16], yaw: 0 });
  const clicks: Vec2[] = [];
  const onPick = (point: Vec2) => clicks.push(point);
  relayScene.set({ role: "west-gallery", completed: false, walk: null });
  const marker = (embedded: boolean) =>
    createElement(MuseumRelayMarkers, { embedded, player, onPick });
  const mounted = await mountR3f(marker(false));
  t.after(async () => {
    await mounted.unmount();
    relayScene.set({ role: null, completed: false, walk: null });
    look(null);
  });
  assert.equal(
    mounted.scene.getObjectByName("museum-relay-west-gallery"),
    undefined,
  );
  assert.equal(relayScene.get().walk, null);
  await mounted.render(marker(true));
  const group = mounted.scene.getObjectByName("museum-relay-west-gallery");
  assert.ok(group);
  assert.deepEqual(group.position.toArray(), [-3, 0.035, 0]);
  assert.equal(group.children.length, 2);
  const instance: unknown = Reflect.get(group, "__r3f");
  assert.ok(instance && typeof instance === "object");
  const handlers: unknown = Reflect.get(instance, "handlers");
  assert.ok(handlers && typeof handlers === "object");
  const click: unknown = Reflect.get(handlers, "onClick");
  assert.equal(typeof click, "function");
  if (typeof click !== "function") throw Error("No marker click handler");
  let stopped = 0;
  const stopPropagation = () => stopped++;
  const pick = (delta: number) => {
    Reflect.apply(click, undefined, [{ delta, stopPropagation }]);
  };
  look(2);
  pick(10);
  assert.equal(clicks.length, 0);
  pick(0);
  assert.equal(stopped, 1);
  assert.equal(tour.get().focus, null);
  assert.ok(Math.abs(clicks[0][0] - -259) < 0.001);
  assert.ok(Math.abs(clicks[0][1] - 20.3) < 0.001);
  const walk = relayScene.get().walk;
  assert.ok(walk);
  player.pos.set(0, 0, 0);
  walk();
  assert.equal(clicks.length, 1);
  player.pos.set(-262, 0, 16);
  await act(async () => relayScene.set({ completed: true }));
  assert.equal(relayScene.get().walk, null);
  assert.ok(group.children[0] instanceof Mesh);
  const material: unknown = group.children[0].material;
  assert.ok(material instanceof MeshBasicMaterial);
  assert.ok(material.color.equals(new Color("#5cde96")));
  await act(async () =>
    relayScene.set({ role: "east-gallery", completed: false }),
  );
  assert.ok(mounted.scene.getObjectByName("museum-relay-east-gallery"));
  assert.ok(relayScene.get().walk);
  await mounted.render(marker(false));
  assert.equal(relayScene.get().walk, null);
});
