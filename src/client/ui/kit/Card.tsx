// A transient status card: the shared Panel frame with an accent hairline.
// Callers retain their status role, live announcement and dismissal behavior.
import { Panel, type PanelProps } from "./Panel.tsx";
import { joinClass } from "./text.ts";

export function Card(props: PanelProps) {
  return <Panel {...props} className={joinClass("ui-card", props.className)} />;
}
