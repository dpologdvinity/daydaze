// A transient status card: the shared Panel frame with an accent hairline.
// Callers retain their status role, live announcement and dismissal behavior.
import { Panel, type PanelProps } from "./Panel.tsx";
import { joinClass } from "./text.ts";

// Same props as Panel; adds the `ui-card` class (styled in styles/kit.css) for the accent hairline.
export function Card(props: PanelProps) {
  return <Panel {...props} className={joinClass("ui-card", props.className)} />;
}
