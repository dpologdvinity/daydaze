// Real R3F mounts of fixture overlays: graphics ownership, motion preference,
// sign textures and removed layers. The renderer is stubbed and no GL draws.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import * as THREE from "three";
import { FESTIVAL_SITES } from "../../../game/events/festivals/decor.ts";
import { ReducedMotionContext } from "../../motion.ts";
import { installFakeCanvas } from "../../testing/fakeCanvas.test.ts";
import { act, mountR3f } from "../../testing/mountR3f.test.ts";
import {
  FestivalCityDecor,
  FestivalFixtures,
  FestivalRoomDecor,
} from "./FestivalDecor.tsx";
import { createPlayer } from "../../world/PlayerController.tsx";
import { cityFestivalAudio, roomFestivalAudio } from "./festivalAudio.ts";
import { cityFurniture } from "../street/cityFurnitureState.ts";
import { setNeighborhood } from "../here.ts";

test("fixture renderer changes detail and disposes old buffers and sign textures on rollover/unmount", async (t) => {
  const canvases = installFakeCanvas(t);
  const sites = FESTIVAL_SITES;
  const mount = await mountR3f(
    createElement(FestivalFixtures, { sites, detail: "low" }),
  );
  t.after(() => mount.unmount());
  const roof = mount.scene.getObjectByName("festival-site-lunar-market-roof");
  assert.ok(roof);
  const glow = roof.getObjectByName("festival-glow");
  assert.ok(
    glow instanceof THREE.InstancedMesh &&
      glow.material instanceof THREE.MeshBasicMaterial,
  );
  const material = glow.material;
  const sign = roof.children.find(
    (c) => c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh),
  );
  assert.ok(
    sign instanceof THREE.Mesh &&
      sign.material instanceof THREE.MeshBasicMaterial &&
      sign.material.map,
  );
  const texture = sign.material.map;
  assert.ok(
    canvases.some((c) =>
      c.calls.some(
        (call) => call[0] === "fillText" && call[1] === "LANTERN FESTIVAL",
      ),
    ),
  );
  assert.ok(
    canvases.some((c) =>
      c.calls.some(
        (call) => call[0] === "fillText" && call[1] === "SUMMER FAIR",
      ),
    ),
  );
  let disposals = 0;
  glow.addEventListener("dispose", () => disposals++);
  texture.addEventListener("dispose", () => disposals++);
  await mount.frames(2, 0.3);
  assert.notEqual(material.color.r, 1);
  await mount.render(
    createElement(
      ReducedMotionContext.Provider,
      { value: true },
      createElement(FestivalFixtures, { sites, detail: "high" }),
    ),
  );
  const newGlow = mount.scene.getObjectByName("festival-glow");
  assert.ok(
    newGlow instanceof THREE.InstancedMesh &&
      newGlow.material instanceof THREE.MeshBasicMaterial,
  );
  await mount.frames(2, 0.3);
  assert.equal(newGlow.material.color.r, 1);
  assert.ok(disposals >= 1);
  await mount.render(
    createElement(FestivalFixtures, { sites: [], detail: "high" }),
  );
  assert.equal(
    mount.scene.getObjectByName("festival-site-lunar-market-roof"),
    undefined,
  );
  assert.ok(disposals >= 2);
});

test("planned sites do not mount in the live city or any ordinary room and the city audio cue clears", async (t) => {
  const previous = cityFurniture.get();
  cityFurniture.set({ at: [280, 46.3], overview: false });
  setNeighborhood("chinatown-koreatown");
  const mount = await mountR3f(createElement(FestivalCityDecor));
  let unmounted = false;
  t.after(async () => {
    if (!unmounted) await mount.unmount();
    cityFurniture.set(previous);
    setNeighborhood("downtown");
  });
  assert.equal(
    mount.scene.getObjectByName("festival-site-lunar-market-roof"),
    undefined,
  );
  assert.equal(cityFestivalAudio.get().sound, undefined);
  await act(async () => cityFurniture.set({ overview: true }));
  assert.equal(cityFestivalAudio.get().sound, undefined);
  await mount.render(createElement(FestivalRoomDecor, { room: "ramen-shop" }));
  assert.equal(
    mount.scene.getObjectByName("festival-site-lunar-ramen"),
    undefined,
  );
  await mount.render(createElement(FestivalRoomDecor, { room: "city" }));
  assert.equal(
    mount.scene.getObjectByName("festival-site-lunar-ramen"),
    undefined,
  );
  await mount.unmount();
  unmounted = true;
  assert.equal(cityFestivalAudio.get().sound, undefined);
});

test("standalone room mount owns and releases its locality cue as the player moves", async (t) => {
  const player = createPlayer({ position: [0, 4.6], yaw: 0 });
  const mount = await mountR3f(
    createElement(FestivalRoomDecor, { room: "amusement-park", player }),
  );
  t.after(() => mount.unmount());
  assert.deepEqual(roomFestivalAudio.get(), {
    room: "amusement-park",
    sound: undefined,
  });
  await mount.frames();
  player.pos.set(0, 0, -55);
  await mount.frames();
  assert.deepEqual(roomFestivalAudio.get(), {
    room: "amusement-park",
    sound: undefined,
  });
  await mount.render(createElement(FestivalRoomDecor, { room: "city" }));
  assert.deepEqual(roomFestivalAudio.get(), { room: null, sound: undefined });
});
