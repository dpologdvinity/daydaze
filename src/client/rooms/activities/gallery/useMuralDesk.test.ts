// The private gallery bridge validates the real latest save and pays only the
// normal one-time hobby claim, even if a draft outlives an account switch.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "../../../test-dom.ts";
import { createDefaultSave, type SaveV1 } from "../../../../game/save.ts";
import {
  writeMuralSlot,
  type MuralMark,
} from "../../../../game/hobbies/murals.ts";

const marks: MuralMark[] = [
  { shape: "star", paint: 2, size: 2, turn: 0, x: 2, y: 3 },
  { shape: "leaf", paint: 6, size: 1, turn: 1, x: 4, y: 3 },
  { shape: "beam", paint: 7, size: 2, turn: 0, x: 6, y: 3 },
];

describe("useMuralDesk", () => {
  let restore: () => void;
  let rtl: typeof import("@testing-library/react");
  let hook: (typeof import("./useMuralDesk.ts"))["useMuralDesk"];
  let desk: (typeof import("./muralDesk.ts"))["muralDesk"];
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    ({ useMuralDesk: hook } = await import("./useMuralDesk.ts"));
    ({ muralDesk: desk } = await import("./muralDesk.ts"));
  });
  after(() => {
    rtl.cleanup();
    restore();
  });

  test("commits, pays once, and rejects a stale profile or revision", () => {
    let current = createDefaultSave("Artist");
    const latest = { current };
    const setSave = (change: (save: SaveV1) => SaveV1) => {
      current = change(current);
      latest.current = current;
    };
    const mounted = rtl.renderHook(({ save }) => hook(save, latest, setSave), {
      initialProps: { save: current },
    });
    const owner = desk.get().owner;
    const action = {
      kind: "write" as const,
      slot: "sunrise" as const,
      marks,
      expected: undefined,
      id: "save",
    };
    const committed = desk.get().commit?.(owner, action);
    assert.ok(committed);
    assert.equal(current.progression.xp.fame, 20);
    assert.equal(current.murals?.slots.sunrise?.marks?.length, 3);
    assert.ok(desk.get().commit?.(owner, action));
    assert.equal(current.progression.xp.fame, 20);
    assert.equal(
      desk.get().commit?.(owner, { ...action, id: "different" }),
      null,
    );
    mounted.rerender({ save: current });
    assert.equal(desk.get().portfolio, current.murals);
    current = createDefaultSave("Other");
    latest.current = current;
    assert.equal(desk.get().commit?.(owner, { ...action, id: "stale" }), null);
    mounted.rerender({ save: current });
    assert.equal(desk.get().portfolio, undefined);
    assert.equal(current.murals, undefined);
    mounted.unmount();
    assert.equal(desk.get().commit, null);
  });

  test("the functional updater also refuses a changed save after preview", () => {
    const before = createDefaultSave("Artist");
    let current = createDefaultSave("New player");
    const latest = { current: before };
    const setSave = (change: (save: SaveV1) => SaveV1) => {
      current = change(current);
    };
    const mounted = rtl.renderHook(() => hook(before, latest, setSave));
    assert.ok(
      desk.get().commit?.(desk.get().owner, {
        kind: "write",
        slot: "sunrise",
        marks,
        expected: undefined,
        id: "racing",
      }),
    );
    assert.equal(current.murals, undefined);
    mounted.unmount();
  });

  test("a same-profile update that changes the edited revision wins the race", () => {
    const before = createDefaultSave("Artist");
    const newer = writeMuralSlot(
      undefined,
      "sunrise",
      marks,
      undefined,
      "remote",
    );
    assert.ok(newer);
    let current: SaveV1 = { ...before, murals: newer };
    const latest = { current: before };
    const setSave = (change: (save: SaveV1) => SaveV1) => {
      current = change(current);
    };
    const mounted = rtl.renderHook(() => hook(before, latest, setSave));
    const draft = desk.get().commit?.(desk.get().owner, {
      kind: "write",
      slot: "sunrise",
      marks,
      expected: undefined,
      id: "stale-draft",
    });
    assert.ok(draft);
    assert.equal(current.murals, newer);
    assert.equal(current.progression.xp.fame, 0);
    mounted.unmount();
  });
});
