// The kit count badge: a small accent pill holding a number, such as the
// "More actions" count. Numbers over 99 show as "99+".
import type { HTMLAttributes } from "react";
import { formatCount, joinClass } from "./text.ts";

export type CountProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  value: number;
};

// `value` is formatted by formatCount (99+ cap); other span props pass through.
export function Count(props: CountProps) {
  const { value, className, ...rest } = props;
  return (
    <span {...rest} className={joinClass("ui-count", className)}>
      {formatCount(value)}
    </span>
  );
}
