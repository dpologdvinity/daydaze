// Real RoomAudio integration with the shared controller: festival playback
// follows the occupied locality, respects the ordinary room track, and stops
// when a preview/streamed scene is removed. No Web Audio graph or network.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "./test-dom.ts";
import { getSharedAudioBus } from "../audio/audioBus.ts";
import type { TrackId } from "../game/core/trackId.ts";
import { toAudioContext } from "../audio/fakeAudioContext.ts";
import {
  peekSharedJukeboxController,
  setSharedJukeboxController,
} from "../audio/sharedJukebox.ts";
import { getSharedJukeboxController } from "../audio/proceduralJukebox.ts";
import {
  cityFestivalAudio,
  roomFestivalAudio,
} from "./city/events/festivalAudio.ts";
import { setWalkInVenue } from "./city/here.ts";
import { carExtras } from "./city/traffic/carExtras.ts";
import { submergedView } from "./world/submerged.ts";

describe("RoomAudio festival playback", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let h: typeof import("react").createElement;
  let RoomAudio: typeof import("./RoomAudio.tsx").RoomAudio;
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    ({ RoomAudio } = await import("./RoomAudio.tsx"));
  });
  after(() => restore());
  test("the one audio owner switches festival tracks, honors radio, restores the ordinary mix and clears on departure", async (t) => {
    const bus = getSharedAudioBus();
    const muted = bus.isMasterMuted();
    const previousController = peekSharedJukeboxController();
    const controller = getSharedJukeboxController();
    const radio = carExtras.get().station;
    const submerged = submergedView.get().on;
    const priorCity = cityFestivalAudio.get(),
      priorRoom = roomFestivalAudio.get();
    let remaining = 0;
    const running = toAudioContext({ currentTime: 0, state: "running" });
    t.mock.method(bus, "getContext", () => (remaining-- > 0 ? running : null));
    const played: string[] = [];
    let stopped = 0;
    let current: TrackId | null = null;
    t.mock.method(controller, "playTrack", (id: string) => {
      assert.ok(
        id === "canopy-lofi" ||
          id === "roller-disco" ||
          id === "carnival-calliope",
      );
      current = id;
      played.push(id);
      return true;
    });
    t.mock.method(controller, "stopTrack", () => {
      stopped++;
      current = null;
    });
    t.mock.method(controller, "getCurrentTrack", () => current);
    t.mock.method(controller, "isPlaying", () => current !== null);
    t.mock.method(controller, "setMusicVolume", () => {});
    cityFestivalAudio.set({ sound: undefined });
    roomFestivalAudio.set({ room: null, sound: undefined });
    carExtras.set({ station: null });
    submergedView.set({ on: false });
    setWalkInVenue(null);
    const view = rtl.render(h(RoomAudio, { room: "city", muted: false }));
    t.after(() => {
      view.unmount();
      cityFestivalAudio.set(priorCity);
      roomFestivalAudio.set(priorRoom);
      carExtras.set({ station: radio });
      submergedView.set({ on: submerged });
      bus.setMasterMuted(muted);
      if (previousController !== controller) {
        controller.dispose();
        setSharedJukeboxController(previousController);
      }
    });
    // Only the two gesture reads see a running context; loop decoding and
    // preload remain inert. The controller still receives real UI decisions.
    remaining = 2;
    await rtl.act(async () => {
      rtl.fireEvent.pointerDown(window);
    });
    assert.ok(stopped > 0);
    await rtl.act(async () => cityFestivalAudio.set({ sound: "market" }));
    assert.equal(played.at(-1), "canopy-lofi");
    await rtl.act(async () => carExtras.set({ station: "roller-disco" }));
    assert.equal(played.at(-1), "roller-disco");
    await rtl.act(async () => carExtras.set({ station: null }));
    assert.equal(played.at(-1), "canopy-lofi");
    const playedBefore = played.length;
    await rtl.act(async () =>
      view.rerender(h(RoomAudio, { room: "plaza", muted: false })),
    );
    assert.equal(played.length, playedBefore, "same track keeps playing");
    await rtl.act(async () =>
      view.rerender(h(RoomAudio, { room: "city", muted: false })),
    );
    await rtl.act(async () => setWalkInVenue("ramen-shop"));
    assert.equal(current, null, "the ordinary walk-in music bed owns playback");
    await rtl.act(async () => setWalkInVenue(null));
    assert.equal(current, "canopy-lofi");
    await rtl.act(async () =>
      roomFestivalAudio.set({ room: "amusement-park", sound: "fair" }),
    );
    await rtl.act(async () =>
      view.rerender(h(RoomAudio, { room: "amusement-park", muted: true })),
    );
    assert.equal(played.at(-1), "carnival-calliope");
    assert.equal(bus.isMasterMuted(), true);
    await rtl.act(async () => cityFestivalAudio.set({ sound: undefined }));
    await rtl.act(async () =>
      view.rerender(h(RoomAudio, { room: "city", muted: false })),
    );
    assert.ok(stopped > 1);
  });
});
