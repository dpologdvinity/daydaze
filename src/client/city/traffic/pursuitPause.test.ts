// Tests for single-player police pursuit pausing while blocking dialogs are open.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import { gatePursuitTick, hasBlockingDialog } from "./pursuitPause.ts";

describe("hasBlockingDialog", () => {
  let restore: () => void;

  before(() => {
    restore = installDom();
  });

  after(() => {
    restore();
  });

  test("returns false when no dialog is mounted", () => {
    document.body.innerHTML = "";
    assert.equal(hasBlockingDialog(document), false);
  });

  test("detects Menu and City map ARIA dialogs", () => {
    document.body.innerHTML =
      '<div id="game-menu" role="dialog" aria-label="Menu"></div>';
    assert.equal(hasBlockingDialog(document), true);

    document.body.innerHTML =
      '<div class="city-map" role="dialog" aria-label="City map"></div>';
    assert.equal(hasBlockingDialog(document), true);
  });

  test("detects open native dialogs and ignores closed ones", () => {
    document.body.innerHTML = '<dialog aria-label="Credits"></dialog>';
    assert.equal(hasBlockingDialog(document), false);

    document.body.innerHTML =
      '<dialog role="dialog" aria-label="Credits"></dialog>';
    assert.equal(hasBlockingDialog(document), false);

    document.body.innerHTML = '<dialog open aria-label="Credits"></dialog>';
    assert.equal(hasBlockingDialog(document), true);

    document.body.innerHTML =
      '<dialog open role="dialog" aria-label="Credits"></dialog>';
    assert.equal(hasBlockingDialog(document), true);

    document.body.innerHTML =
      '<dialog open aria-modal="false" aria-label="Hint"></dialog>';
    assert.equal(hasBlockingDialog(document), false);
  });

  test("ignores non-modal ARIA dialogs", () => {
    document.body.innerHTML =
      '<div role="dialog" aria-modal="false" aria-label="Welcome"></div>';
    assert.equal(hasBlockingDialog(document), false);
  });
});

describe("gatePursuitTick", () => {
  test("pauses single-player pursuit while a blocking dialog is open without resetting capture", () => {
    const gate = gatePursuitTick({
      previous: 1000,
      now: 14_050,
      maxDtMs: 150,
      ready: true,
      hidden: false,
      online: false,
      dialogOpen: true,
    });
    assert.deepEqual(gate, {
      run: false,
      previous: 14_050,
      resetCapture: false,
      pauseMs: 13_050,
    });
  });

  test("resumes cleanly without a time jump after closing the dialog", () => {
    const paused = gatePursuitTick({
      previous: 1000,
      now: 21_000,
      maxDtMs: 150,
      ready: true,
      hidden: false,
      online: false,
      dialogOpen: true,
    });
    assert.equal(paused.run, false);
    assert.equal(paused.previous, 21_000);

    const resumed = gatePursuitTick({
      previous: paused.previous,
      now: 21_050,
      maxDtMs: 150,
      ready: true,
      hidden: false,
      online: false,
      dialogOpen: false,
    });
    assert.deepEqual(resumed, {
      run: true,
      previous: 21_050,
      dt: 50,
    });
  });

  test("keeps multiplayer pursuit live while a blocking dialog is open", () => {
    const gate = gatePursuitTick({
      previous: 1000,
      now: 1050,
      maxDtMs: 150,
      ready: true,
      hidden: false,
      online: true,
      dialogOpen: true,
    });
    assert.deepEqual(gate, {
      run: true,
      previous: 1050,
      dt: 50,
    });
  });

  test("resets capture when scene is not ready or document is hidden", () => {
    assert.deepEqual(
      gatePursuitTick({
        previous: 1000,
        now: 1100,
        maxDtMs: 150,
        ready: false,
        hidden: false,
        online: false,
        dialogOpen: false,
      }),
      { run: false, previous: 1100, resetCapture: true, pauseMs: 0 },
    );

    assert.deepEqual(
      gatePursuitTick({
        previous: 1000,
        now: 1100,
        maxDtMs: 150,
        ready: true,
        hidden: true,
        online: true,
        dialogOpen: false,
      }),
      { run: false, previous: 1100, resetCapture: true, pauseMs: 0 },
    );
  });

  test("preserves pause duration across hidden ticks while a single-player dialog is open", () => {
    assert.deepEqual(
      gatePursuitTick({
        previous: 1000,
        now: 6000,
        maxDtMs: 150,
        ready: true,
        hidden: true,
        online: false,
        dialogOpen: true,
      }),
      { run: false, previous: 6000, resetCapture: true, pauseMs: 5000 },
    );

    assert.deepEqual(
      gatePursuitTick({
        previous: 1000,
        now: 6000,
        maxDtMs: 150,
        ready: true,
        hidden: true,
        online: true,
        dialogOpen: true,
      }),
      { run: false, previous: 6000, resetCapture: true, pauseMs: 0 },
    );
  });

  test("clamps dt to maxDtMs and clamps negative elapsed to zero", () => {
    assert.deepEqual(
      gatePursuitTick({
        previous: 1000,
        now: 5000,
        maxDtMs: 150,
        ready: true,
        hidden: false,
        online: false,
        dialogOpen: false,
      }),
      { run: true, previous: 5000, dt: 150 },
    );

    assert.deepEqual(
      gatePursuitTick({
        previous: 2000,
        now: 1500,
        maxDtMs: 150,
        ready: true,
        hidden: false,
        online: false,
        dialogOpen: true,
      }),
      { run: false, previous: 1500, resetCapture: false, pauseMs: 0 },
    );
  });
});
