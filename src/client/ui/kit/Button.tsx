// The kit button: primary (accent), secondary (glass), ghost (bare) and icon
// (square). Forwards `aria-*`, `type`, `disabled`, `className` and every other
// button attribute. A label past 22 characters is cut, but the full text stays
// the accessible name and the tooltip.
import type { ButtonHTMLAttributes } from "react";
import { joinClass, LABEL_MAX, truncateLabel } from "./text.ts";

type Base = ButtonHTMLAttributes<HTMLButtonElement>;

export type ButtonProps =
  | (Base & { variant?: "primary" | "secondary" | "ghost" })
  // An icon button has no visible words, so its accessible name is required.
  | (Base & { variant: "icon"; "aria-label": string });

export function Button(props: ButtonProps) {
  const { variant = "secondary", className, children, ...rest } = props;
  const cut =
    typeof children === "string" && Array.from(children).length > LABEL_MAX;
  return (
    <button
      type="button"
      {...rest}
      className={joinClass("ui-button", className)}
      data-variant={variant}
      {...(cut
        ? {
            title: rest.title ?? children,
            "aria-label": rest["aria-label"] ?? children,
          }
        : {})}
    >
      {cut ? truncateLabel(children) : children}
    </button>
  );
}
