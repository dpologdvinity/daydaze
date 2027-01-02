// The rotating salvage catalog and apartment restoration workbench. Existing
// craftDesk settles the timed repair and its material/score receipt together.
import { useEffect, useState } from "react";
import {
  ANTIQUES,
  ANTIQUE_FINISHES,
  ANTIQUE_IDS,
  antiqueRecipeFor,
  antiqueStock,
  appraiseAntique,
  type AntiqueId,
  type AntiqueFinish,
} from "../../../../game/hobbies/antiqueCatalog.ts";
import {
  antiqueCraftReady,
  beginCraft,
  canCraft,
  craftInputs,
  CRAFT_SECONDS,
  finishCraft,
  type CraftRun,
} from "../../../../game/hobbies/crafting.ts";
import {
  commissionReady,
  restoredAntique,
  type AntiqueAction,
} from "../../../../game/hobbies/antiqueWorkshop.ts";
import { dayOf } from "../../../../game/economy/challenges.ts";
import { historyFull } from "../../../../game/progression/hobbyHistory.ts";
import { sameSaveIdentity, type SaveV1 } from "../../../../game/save.ts";
import { account, accountHobby } from "../../../net/account.ts";
import {
  readCityDateSnapshot,
  useCityDateSnapshot,
} from "../../../city/weather/season.ts";
import {
  serviceIsOpen,
  useServiceStatus,
} from "../../../city/weather/daylight.ts";
import { Button, Panel } from "../../../ui/kit/index.ts";
import { craftDesk } from "../crafting/craftDesk.ts";
import { playSoundFile } from "../../../../audio/soundFiles.ts";

/** Original preview silhouettes show the actual treatment and worn appearance. */
export function AntiquePreview({
  id,
  finish,
}: {
  id: AntiqueId;
  finish?: AntiqueFinish;
}) {
  return (
    <div
      className={`antique-preview antique-${id} antique-${finish ?? "worn"}`}
      role="img"
      aria-label={`${ANTIQUES[id].name}, ${finish ?? "worn"}`}
    >
      <div className="antique-object">
        <span />
        <span />
      </div>
      <small>
        {finish === "conserve"
          ? "Conserved original"
          : finish === "refinish"
            ? "Refinished"
            : "Before restoration"}
      </small>
    </div>
  );
}

type Pending = { run: CraftRun; save: SaveV1; accountId: string | undefined };
export function AntiqueWorkshopPanel({
  atShop,
  onBack,
  onAction,
}: {
  atShop: boolean;
  onBack: () => void;
  onAction: (action: AntiqueAction) => void;
}) {
  const { save, commit } = craftDesk.use();
  const [selected, setSelected] = useState<AntiqueId>("box");
  const [finish, setFinish] = useState<AntiqueFinish>("conserve");
  const [pending, setPending] = useState<Pending | null>(null);
  const [now, setNow] = useState(Date.now);
  const [feedback, setFeedback] = useState("");
  const day = dayOf(useCityDateSnapshot().nowMs);
  const closed = useServiceStatus("thrift-temple");
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [pending]);
  const title = atShop ? "Antique appraisal" : "Antique workshop";
  if (!save)
    return (
      <Panel title={title} className="room-game-panel">
        <p>Loading your materials…</p>
      </Panel>
    );
  const available = atShop
    ? antiqueStock(day)
    : ANTIQUE_IDS.filter((id) => save.antiqueJournal?.stages[id]);
  const active = available.includes(selected) ? selected : available[0];
  const bound = accountHobby(save);
  const full = historyFull(save.crafts.history, bound);
  return (
    <Panel
      title={title}
      aria-label={title}
      className="room-game-panel"
      onClose={onBack}
      closeLabel="Back to furniture restoration"
    >
      <button type="button" onClick={onBack}>
        Furniture restoration
      </button>
      {atShop ? (
        <p>
          Two free salvage finds rotate each day. Inspect the condition and
          identify the right treatment before taking one home.
        </p>
      ) : (
        <p>
          Clean and prepare your find, then restore it with harvested materials.
          A conservative finish unlocks the polished cosmetic variant.
        </p>
      )}
      {atShop && closed && <p role="status">{closed}</p>}
      {!active ? (
        <p>Find antiques at Thrift Temple before using this workbench.</p>
      ) : (
        <>
          <div className="game-row" role="group" aria-label="Antique finds">
            {available.map((id) => (
              <Button
                key={id}
                type="button"
                aria-pressed={id === active}
                disabled={!!pending}
                onClick={() => {
                  setSelected(id);
                  setFinish("conserve");
                  setFeedback("");
                }}
              >
                {ANTIQUES[id].name}
              </Button>
            ))}
          </div>
          <AntiquePreview id={active} />
          <strong>{ANTIQUES[active].name}</strong>
          <p>{ANTIQUES[active].origin}</p>
          <p>{ANTIQUES[active].condition}</p>
          {atShop ? (
            <>
              {!save.antiqueJournal?.stages[active] && (
                <>
                  <strong>{ANTIQUES[active].question}</strong>
                  {ANTIQUES[active].choices.map((answer, index) => (
                    <button
                      type="button"
                      key={answer}
                      disabled={!!closed}
                      onClick={() => {
                        if (!serviceIsOpen("thrift-temple")) return;
                        const result = appraiseAntique(
                          save.antiqueJournal,
                          active,
                          index,
                          dayOf(readCityDateSnapshot().nowMs),
                        );
                        setFeedback(result.feedback);
                        onAction({
                          kind: "appraise",
                          id: active,
                          answer: index,
                        });
                      }}
                    >
                      {answer}
                    </button>
                  ))}
                </>
              )}
              {save.antiqueJournal?.stages[active] === "appraised" && (
                <button
                  type="button"
                  disabled={!!closed}
                  onClick={() => {
                    if (serviceIsOpen("thrift-temple")) {
                      onAction({ kind: "acquire", id: active });
                      void playSoundFile("shop-checkout", 0.5);
                      setFeedback(
                        "Find claimed. Continue at your apartment workbench.",
                      );
                    }
                  }}
                >
                  Claim free salvage
                </button>
              )}
              {save.antiqueJournal?.stages[active] &&
                save.antiqueJournal.stages[active] !== "appraised" && (
                  <p>Acquired · finish it at home.</p>
                )}
            </>
          ) : (
            <>
              {save.antiqueJournal?.stages[active] === "appraised" && (
                <p>
                  Return to Thrift Temple when this find rotates in, then claim
                  it.
                </p>
              )}
              {save.antiqueJournal?.stages[active] === "acquired" && (
                <button
                  type="button"
                  onClick={() => {
                    onAction({ kind: "clean", id: active });
                    void playSoundFile("craft-paper", 0.6);
                  }}
                >
                  Clean the surface
                </button>
              )}
              {save.antiqueJournal?.stages[active] === "cleaned" && (
                <button
                  type="button"
                  onClick={() => {
                    onAction({ kind: "prepare", id: active });
                    void playSoundFile("craft-straw", 0.6);
                  }}
                >
                  Prepare the repair
                </button>
              )}
              {save.antiqueJournal?.stages[active] === "prepared" && (
                <>
                  <div
                    className="game-row"
                    role="group"
                    aria-label="Restoration technique"
                  >
                    {ANTIQUE_FINISHES.map((choice) => (
                      <Button
                        type="button"
                        key={choice}
                        disabled={!!pending}
                        aria-pressed={finish === choice}
                        onClick={() => setFinish(choice)}
                      >
                        {choice === "conserve"
                          ? "Conserve original"
                          : "Refinish"}
                      </Button>
                    ))}
                  </div>
                  <AntiquePreview id={active} finish={finish} />
                  {restoredAntique(
                    save.crafts,
                    antiqueRecipeFor(active, finish),
                    bound,
                  ) ? (
                    <button
                      type="button"
                      onClick={() =>
                        onAction({
                          kind: "display",
                          recipe: antiqueRecipeFor(active, finish),
                        })
                      }
                    >
                      {save.antiqueJournal?.display ===
                      antiqueRecipeFor(active, finish)
                        ? "Displayed in apartment"
                        : "Display on apartment shelf"}
                    </button>
                  ) : (
                    <>
                      {save.crafts.records[antiqueRecipeFor(active, finish)] ? (
                        <p>Saving restoration…</p>
                      ) : (
                        <>
                          {finish === "refinish" &&
                            !save.crafts.records[
                              antiqueRecipeFor(active, "conserve")
                            ] && (
                              <p>
                                Conserve the original first to unlock this
                                technique.
                              </p>
                            )}
                          <ul aria-label="Repair materials">
                            {craftInputs(
                              antiqueRecipeFor(active, finish),
                            ).farm.map(([crop, count]) => (
                              <li key={crop}>
                                {crop} · {save.farm.groceries[crop]}/{count}
                              </li>
                            ))}
                            {craftInputs(
                              antiqueRecipeFor(active, finish),
                            ).garden.map(([crop, count]) => (
                              <li key={crop}>
                                {crop} · {save.garden.produce[crop]}/{count}
                              </li>
                            ))}
                          </ul>
                          {!pending ? (
                            <button
                              type="button"
                              disabled={
                                full ||
                                !commit ||
                                (finish === "refinish" &&
                                  !restoredAntique(
                                    save.crafts,
                                    antiqueRecipeFor(active, "conserve"),
                                    bound,
                                  )) ||
                                !canCraft(
                                  save,
                                  antiqueRecipeFor(active, finish),
                                ) ||
                                !antiqueCraftReady(
                                  save,
                                  antiqueRecipeFor(active, finish),
                                )
                              }
                              onClick={() => {
                                const run = beginCraft(
                                  save,
                                  antiqueRecipeFor(active, finish),
                                  null,
                                  Date.now(),
                                  crypto.randomUUID(),
                                );
                                if (!run) return;
                                setPending({
                                  run,
                                  save,
                                  accountId: account.get().me?.id,
                                });
                                setNow(run.startedAt);
                                setFeedback("");
                                void playSoundFile("craft-straw", 0.6);
                              }}
                            >
                              Begin timed repair
                            </button>
                          ) : (
                            <>
                              <progress
                                aria-label="Repair progress"
                                max={CRAFT_SECONDS}
                                value={Math.min(
                                  CRAFT_SECONDS,
                                  Math.max(
                                    0,
                                    (now - pending.run.startedAt) / 1000,
                                  ),
                                )}
                              />
                              <button
                                type="button"
                                disabled={
                                  now - pending.run.startedAt <
                                  CRAFT_SECONDS * 1000
                                }
                                onClick={() => {
                                  if (
                                    !commit ||
                                    !sameSaveIdentity(save, pending.save) ||
                                    account.get().me?.id !==
                                      pending.accountId ||
                                    finishCraft(
                                      save,
                                      pending.run,
                                      Date.now(),
                                    ) === save
                                  )
                                    setFeedback(
                                      "Repair interrupted. Check your materials and start again.",
                                    );
                                  else {
                                    commit(pending.run);
                                    setFeedback(
                                      "Repair complete. Your materials and finish are saved together.",
                                    );
                                    void playSoundFile("craft-ceramic", 0.6);
                                  }
                                  setPending(null);
                                }}
                              >
                                Keep restored antique
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPending(null);
                                  setFeedback(
                                    "Repair cancelled. No materials spent.",
                                  );
                                }}
                              >
                                Cancel repair
                              </button>
                            </>
                          )}
                          {full && (
                            <p>
                              Sync your pending crafts before starting another
                              repair.
                            </p>
                          )}
                        </>
                      )}
                    </>
                  )}
                  <strong>Collector commission</strong>
                  <p>{ANTIQUES[active].commission} · 20 Fame XP</p>
                  <button
                    type="button"
                    disabled={
                      save.antiqueJournal?.commissions.includes(active) ||
                      !commissionReady(save.crafts, active, bound)
                    }
                    onClick={() => {
                      onAction({ kind: "commission", id: active });
                      void playSoundFile("shop-checkout", 0.5);
                    }}
                  >
                    {save.antiqueJournal?.commissions.includes(active)
                      ? "Commission completed"
                      : "Fulfill commission"}
                  </button>
                </>
              )}
            </>
          )}
        </>
      )}
      <p role="status">{feedback}</p>
    </Panel>
  );
}
