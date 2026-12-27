// The thrift restoration steps and their one-time placeable reward.
import { spend } from "./economy/wallet.ts";
import type { Stash } from "./home/stash.ts";

export const ANTIQUE_PRICE = 25;
export const RESTORED_TABLES = [
  "restored-natural-table",
  "restored-walnut-table",
] as const;
export type RestorationFinish = "natural" | "walnut";
export type Restoration =
  | { stage: "worn" | "cleaned" | "sanded" }
  | { stage: "finished"; finish: RestorationFinish };
export type RestorationAction = "buy" | "clean" | "sand" | RestorationFinish;

export function cleanRestoration(value: unknown): Restoration | undefined {
  if (typeof value !== "object" || value === null || !("stage" in value))
    return undefined;
  if (
    value.stage === "worn" ||
    value.stage === "cleaned" ||
    value.stage === "sanded"
  )
    return { stage: value.stage };
  if (
    value.stage === "finished" &&
    "finish" in value &&
    (value.finish === "natural" || value.finish === "walnut")
  )
    return { stage: "finished", finish: value.finish };
  return undefined;
}
export function restoreFurniture<
  T extends { coins: number; stash: Stash; restoration?: Restoration },
>(save: T, action: RestorationAction): T | null {
  const stage = save.restoration?.stage;
  if (action === "buy" && !stage) {
    const coins = spend(save.coins, ANTIQUE_PRICE);
    return coins === null
      ? null
      : { ...save, coins, restoration: { stage: "worn" } };
  }
  if (action === "clean" && stage === "worn")
    return { ...save, restoration: { stage: "cleaned" } };
  if (action === "sand" && stage === "cleaned")
    return { ...save, restoration: { stage: "sanded" } };
  if ((action === "natural" || action === "walnut") && stage === "sanded") {
    const id = action === "natural" ? RESTORED_TABLES[0] : RESTORED_TABLES[1];
    return {
      ...save,
      restoration: { stage: "finished", finish: action },
      stash: { ...save.stash, [id]: (save.stash[id] ?? 0) + 1 },
    };
  }
  return null;
}
