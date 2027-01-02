// Compact dance battle & duet sync HUD for Pulse and the Starlite Roller
// Disco (#213): challenge a venue rival, chain style-matched moves for hype
// and combos, and see the 7-dancer crowd verdict when the Finale buzzer sounds.

import { useEffect, type JSX } from "react";
import {
  roundAt,
  type RivalDifficulty,
} from "../../../../game/dance/battle.ts";
import { STYLE_MOVES } from "../../../../game/dance/venueDances.ts";
import { gradeFor } from "../../../../game/economy/prizes.ts";
import { Button, Panel } from "../../../ui/kit/index.ts";
import {
  battle,
  leaveBattle,
  playMove,
  setDifficulty,
  startBattle,
  tickBattle,
  type BattleVenue,
} from "./battleSession.ts";

const DIFFICULTIES: readonly { id: RivalDifficulty; label: string }[] = [
  { id: "warm", label: "Warm" },
  { id: "hot", label: "Hot" },
  { id: "legend", label: "Legend" },
];

const ROUND_LABEL = {
  warmup: "R1 Warm-up",
  signature: "R2 Signature",
  finale: "R3 Finale",
} as const;

const mmss = (s: number) => {
  const c = Math.max(0, Math.ceil(s));
  return `${Math.floor(c / 60)}:${String(c % 60).padStart(2, "0")}`;
};

/** Dance battle panel shared by Pulse and the Starlite Roller Disco. */
export function BattleHud({ venue }: { venue: BattleVenue }): JSX.Element {
  const s = battle.use();
  useEffect(() => {
    if (s.phase !== "active") return;
    const id = window.setInterval(() => tickBattle(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [s.phase]);

  if (s.phase === "off") {
    return (
      <Panel
        title="Dance battle"
        className="game-panel"
        aria-label="Dance battle"
      >
        <p className="game-call">
          Three 15 s rounds under the spotlight. Match the style, avoid repeats,
          win the crowd.
        </p>
        <div role="group" aria-label="Rival difficulty">
          {DIFFICULTIES.map((d) => (
            <Button
              key={d.id}
              type="button"
              aria-pressed={s.difficulty === d.id}
              onClick={() => setDifficulty(d.id)}
            >
              {d.label}
            </Button>
          ))}
        </div>
        <Button
          type="button"
          className="game-main"
          onClick={() => startBattle(venue, Date.now(), { mode: "battle" })}
        >
          Battle the rival
        </Button>
        <Button
          type="button"
          onClick={() => startBattle(venue, Date.now(), { mode: "duet" })}
        >
          Duet sync
        </Button>
      </Panel>
    );
  }

  if (s.phase === "over" && s.result) {
    const r = s.result;
    const game = r.mode === "duet" ? "dance-duet" : "dance-battle";
    const headline =
      r.mode === "duet"
        ? `Duet complete · ${r.scoreA}`
        : r.winner === "a"
          ? `You win! ${r.scoreA} vs ${r.scoreB}`
          : r.winner === "b"
            ? `${r.rivalName} wins · ${r.scoreA} vs ${r.scoreB}`
            : `Draw · ${r.scoreA} vs ${r.scoreB}`;
    return (
      <Panel
        title="Dance battle"
        className="game-panel"
        aria-label="Dance battle"
      >
        <div data-battle-score={r.scoreA}>
          <strong>{headline}</strong>
          <p>
            Crowd: {r.verdict.votesA} for you · {r.verdict.votesB} for{" "}
            {r.rivalName}
          </p>
          <p>
            {r.uniqueMoves} unique moves · x{r.bestCombo} best combo ·{" "}
            {gradeFor(game, r.scoreA)}
            {r.doublePrize ? " · Club night 2x coins" : ""}
          </p>
        </div>
        <Button
          type="button"
          className="game-main"
          onClick={() => startBattle(venue, Date.now(), { mode: r.mode })}
        >
          Rematch
        </Button>
        <Button type="button" onClick={leaveBattle}>
          Step off
        </Button>
      </Panel>
    );
  }

  const snap = roundAt(s.elapsed);
  const turnLabel =
    s.mode === "duet"
      ? "DUET SYNC"
      : snap.spotlight === "both"
        ? "FINALE"
        : snap.spotlight === "a"
          ? "YOUR TURN"
          : "WATCH";
  const moves = s.rival ? STYLE_MOVES[s.rival.style].slice(0, 4) : [];
  return (
    <Panel
      title="Dance battle"
      className="game-panel"
      aria-label="Dance battle"
    >
      <p>
        <strong>{ROUND_LABEL[snap.id]}</strong> · {mmss(snap.remaining)} ·{" "}
        {turnLabel}
      </p>
      <p>
        You: {Math.round(s.hypeA)} hype (x{s.combo}) · {s.rival?.name}:{" "}
        {Math.round(s.hypeB)} hype
      </p>
      {s.lastNote && <p>{s.lastNote}</p>}
      <div role="group" aria-label="Battle moves">
        {moves.map((m, i) => (
          <Button
            key={m}
            type="button"
            onClick={() => playMove(m, i % 2 === 1)}
          >
            {m}
          </Button>
        ))}
      </div>
      <Button type="button" onClick={leaveBattle}>
        Step off
      </Button>
    </Panel>
  );
}

/** Room panel entry for Pulse. */
export function PulseBattlePanel(): JSX.Element {
  return <BattleHud venue="pulse" />;
}

/** Room panel entry for the Starlite Roller Disco. */
export function RinkBattlePanel(): JSX.Element {
  return <BattleHud venue="roller-rink" />;
}
