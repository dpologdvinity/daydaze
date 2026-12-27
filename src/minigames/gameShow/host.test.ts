// The game-show host's patter: every moment has ten or more handwritten
// lines, none repeats within a bank, every wedge kind has its reaction and a
// pick of any index finds a line.
import assert from "node:assert/strict";
import test from "node:test";
import { WEDGES } from "../../game/events/gameShow.ts";
import {
  HOST_LINES,
  HOST_MOMENTS,
  hostClosing,
  hostLine,
  wheelMoment,
} from "./host.ts";

test("each host moment has ten or more distinct lines", () => {
  for (const moment of HOST_MOMENTS) {
    const bank = HOST_LINES[moment];
    assert.ok(bank.length >= 10, moment);
    assert.equal(new Set(bank).size, bank.length, moment);
    for (const line of bank) assert.ok(line.trim().length > 0, moment);
  }
});

test("every wedge on the wheel has a host reaction", () => {
  for (const wedge of WEDGES) assert.ok(HOST_MOMENTS.includes(wedge.kind));
});

test("hostLine cycles a bank and accepts any whole number", () => {
  const bank = HOST_LINES.right;
  assert.equal(hostLine("right", 0), bank[0]);
  assert.equal(hostLine("right", bank.length + 2), bank[2]);
  assert.equal(hostLine("right", -1), bank[bank.length - 1]);
});

test("consecutive rounds get different reactions", () => {
  for (const moment of ["right", "wrong", "cash"] as const)
    for (let n = 0; n < 12; n++)
      assert.notEqual(hostLine(moment, n), hostLine(moment, n + 1), moment);
});

test("the closing word depends on the total", () => {
  assert.equal(hostClosing(2400), "high");
  assert.equal(hostClosing(1600), "high");
  assert.equal(hostClosing(1599), "low");
  assert.equal(hostClosing(0), "low");
});

test("the host reacts to the wedge landed on, and to a second free spin on its own", () => {
  const index = (kind: string) => WEDGES.findIndex((w) => w.kind === kind);
  assert.equal(wheelMoment([index("double")]), "double");
  assert.equal(
    wheelMoment([index("free-spin"), index("bankrupt")]),
    "bankrupt",
  );
  assert.equal(
    wheelMoment([index("free-spin"), index("free-spin")]),
    "free-spin-again",
  );
  assert.ok(HOST_LINES["free-spin-again"].length >= 10);
});
