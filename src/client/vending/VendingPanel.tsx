// Load the vending menu only near a machine; most visits never need it.
import { type JSX } from "react";
import { LazyPanel } from "../ui/hud/ReloadBoundary.tsx";
import { lazy } from "react";
import { vendingNear } from "./vendingNear.ts";

const VendingMenu = lazy(() =>
  import("./VendingMenu.tsx").then((m) => ({ default: m.VendingMenu })),
);

/** Renders the menu (lazily) only while the player stands at a machine; props are passed straight to `VendingMenu`. */
export function VendingPanel({
  coins,
  onSpend,
}: {
  coins: number;
  onSpend: (price: number) => boolean;
}): JSX.Element | null {
  const { near } = vendingNear.use();
  return !near ? null : (
    <LazyPanel>
      <VendingMenu coins={coins} onSpend={onSpend} />
    </LazyPanel>
  );
}
