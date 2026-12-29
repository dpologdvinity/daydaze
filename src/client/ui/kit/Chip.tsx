// The kit chip: a small pill for a status or a number with a label, such as
// the coin chip or the level chip. `tone` colors the optional leading dot.
import type { HTMLAttributes } from "react";
import { joinClass } from "./text.ts";

export type ChipProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: "neutral" | "accent" | "coin" | "ok" | "warn" | "danger";
  /** Show a leading dot in the tone's color. */
  dot?: boolean;
};

// Renders `data-tone` / `data-dot` for kit.css to style; extra span props
// (role, aria-*) pass through.
export function Chip(props: ChipProps) {
  const { tone = "neutral", dot = false, className, children, ...rest } = props;
  return (
    <span
      {...rest}
      className={joinClass("ui-chip", className)}
      data-tone={tone}
      data-dot={dot || undefined}
    >
      {children}
    </span>
  );
}
