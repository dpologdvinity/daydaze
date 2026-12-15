// The kit sheet: a Panel that docks to the bottom edge on phones (a coarse
// pointer or a viewport 720 px wide or narrower) and sits centered on desktop.
// The breakpoint rule is the pure `isPhoneLayout`; this file only reads the browser.
import { useSyncExternalStore } from "react";
import { isPhoneLayout } from "./breakpoint.ts";
import { Panel, type PanelProps } from "./Panel.tsx";
import { joinClass } from "./text.ts";

const COARSE = "(pointer: coarse)";

function subscribe(notify: () => void): () => void {
  const coarse = window.matchMedia(COARSE);
  window.addEventListener("resize", notify);
  coarse.addEventListener("change", notify);
  return () => {
    window.removeEventListener("resize", notify);
    coarse.removeEventListener("change", notify);
  };
}

const phoneNow = () =>
  isPhoneLayout(window.innerWidth, window.matchMedia(COARSE).matches);

/** True while the phone layout applies; follows resizes and pointer changes. */
export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribe, phoneNow, () => false);
}

export function Sheet(props: PanelProps) {
  const phone = usePhoneLayout();
  return (
    <Panel
      {...props}
      className={joinClass("ui-sheet", props.className)}
      data-dock={phone ? "bottom" : "center"}
    />
  );
}
