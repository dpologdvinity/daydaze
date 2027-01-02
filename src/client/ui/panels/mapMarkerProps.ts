// Accessible SVG map-marker controls shared by the venue and festival layers.
import type { KeyboardEvent as ReactKeyboardEvent } from "react";

/**
 * Keyboard and screen-reader props for a clickable SVG marker: a focusable
 * button that activates on Enter or Space (SVG groups get neither for free).
 */
export function markerProps(name: string, disabled: boolean, go: () => void) {
  return {
    role: "button",
    tabIndex: 0,
    "aria-label": name,
    "aria-disabled": disabled,
    onClick: go,
    onKeyDown: (e: ReactKeyboardEvent<SVGGElement>) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      go();
    },
  };
}
