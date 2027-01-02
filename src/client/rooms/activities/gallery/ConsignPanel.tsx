// Gallery 44 consignment desk panel: list fired pots from the apartment shelf
// onto the three west-wall plinths, track sale timers, and collect payouts
// from sold pieces with handwritten gallerist lines.
import { useEffect, useState, type JSX } from "react";
import { playSaleChime } from "../../../../audio/cozyLoopsSound.ts";
import { loadDialogue, pickLine } from "../../../../game/dialogue/pick.ts";
import {
  askingPrice,
  CONSIGN_FULL_PAY_SALES,
  CONSIGN_SLOTS,
  isSold,
  sellsAt,
  soldCount,
  type Consignment,
} from "../../../../game/economy/consign.ts";
import { GLAZES, type FiredPot } from "../../../../game/minigames/pottery.ts";
import { Button, Card, Panel } from "../../../ui/kit/index.ts";
import {
  collectSoldConsignments,
  consignNow,
  galleryConsign,
  listPotForConsignment,
} from "./consignSession.ts";

/** Short human-readable pot label using the glaze name and target shape. */
function potLabel(pot: FiredPot): string {
  const glaze = GLAZES.find((g) => g.color === pot.glaze)?.name ?? "Glazed";
  return `${glaze} ${pot.target}`;
}

/** Minutes left until a consigned piece sells, rounded up to at least 1 min. */
function minutesLeft(piece: Consignment, now: number): string {
  const leftMs = Math.max(0, sellsAt(piece, now) - now);
  const mins = Math.max(1, Math.ceil(leftMs / 60_000));
  return `${mins} min`;
}

/** Gallery 44 consignment panel showing gallerist dialogue, plinth slots, and shelf pots. */
export function ConsignPanel(): JSX.Element {
  const { pots, consigned, nowOffsetMs } = galleryConsign.use();
  const [line, setLine] = useState("");
  const [note, setNote] = useState("");
  const [tick, setTick] = useState(() => Date.now());
  const now = tick + nowOffsetMs;

  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const say = (
    situation: "action-selling" | "action-sold" | "action-nothing-to-sell",
  ) => {
    void loadDialogue().then(() => {
      const picked = pickLine({
        role: "gallerist",
        situation,
        context: { venue: "gallery" },
        rng: Math.random,
      });
      if (picked) setLine(picked.text);
    });
  };

  useEffect(() => {
    let active = true;
    const initial =
      galleryConsign.get().pots.length === 0 &&
      galleryConsign.get().consigned.pieces.length === 0
        ? "action-nothing-to-sell"
        : "action-selling";
    void loadDialogue().then(() => {
      if (!active) return;
      const picked = pickLine({
        role: "gallerist",
        situation: initial,
        context: { venue: "gallery" },
        rng: Math.random,
      });
      if (picked) setLine(picked.text);
    });
    return () => {
      active = false;
    };
  }, []);

  const sold = soldCount(consigned, now);
  const slotsFull = consigned.pieces.length >= CONSIGN_SLOTS;
  const fullLeft = Math.max(0, CONSIGN_FULL_PAY_SALES - consigned.collected);

  const handleConsign = (index: number) => {
    const piece = listPotForConsignment(index, consignNow());
    if (!piece) return;
    setNote(`Listed ${potLabel(piece.pot)} for ${piece.price} coins.`);
    say("action-selling");
  };

  const handleCollect = () => {
    const res = collectSoldConsignments(consignNow());
    if (res.collected.length === 0) {
      setNote("No payout fits in your wallet right now.");
      return;
    }
    playSaleChime();
    const first = res.collected[0];
    setNote(
      res.collected.length === 1 && first
        ? `Your ${potLabel(first.pot)} sold for ${res.coinsEarned} coins.`
        : `Collected ${res.collected.length} pieces for ${res.coinsEarned} coins.`,
    );
    say("action-sold");
  };

  return (
    <Panel
      title="Gallery 44 consignment"
      className="game-panel"
      aria-label="Gallery 44 consignment"
      data-consigned={consigned.pieces.length}
      data-consigned-sold={sold}
    >
      {line && <p className="game-call">{line}</p>}
      <Card title="On consignment">
        <p>
          Plinths: {consigned.pieces.length}/{CONSIGN_SLOTS} · Full pay left
          today: {fullLeft}
        </p>
        {consigned.pieces.length === 0 ? (
          <p className="game-call">No pieces on the west-wall plinths yet.</p>
        ) : (
          <ul aria-label="Consigned pieces">
            {consigned.pieces.map((piece, i) => {
              const ready = isSold(piece, now);
              return (
                <li key={`${piece.listedAt}-${i}`}>
                  {potLabel(piece.pot)} · {piece.price} coins ·{" "}
                  <strong>{ready ? "SOLD" : minutesLeft(piece, now)}</strong>
                </li>
              );
            })}
          </ul>
        )}
        {sold > 0 && (
          <Button type="button" className="game-main" onClick={handleCollect}>
            Collect ({sold})
          </Button>
        )}
      </Card>

      <Card title="Your shelf">
        <p>Your shelf ({pots.length})</p>
        {pots.length === 0 ? (
          <p className="game-call">
            No fired pots on your shelf. Throw one at Clay Day to consign it.
          </p>
        ) : (
          <div className="game-row" role="group" aria-label="Shelf pots">
            {pots.map((pot, index) => {
              const price = askingPrice(pot);
              return (
                <Button
                  key={`${index}-${pot.target}-${pot.glaze}-${pot.score}`}
                  type="button"
                  disabled={slotsFull}
                  onClick={() => handleConsign(index)}
                >
                  Consign {potLabel(pot)} ({price}c)
                </Button>
              );
            })}
          </div>
        )}
      </Card>
      {note && (
        <p className="game-call" role="status">
          {note}
        </p>
      )}
    </Panel>
  );
}
