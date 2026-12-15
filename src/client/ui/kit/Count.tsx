// The kit count badge: a small accent pill holding a number, such as the
// "More actions" count. Large numbers show as "99+".
import type { HTMLAttributes } from "react";
import { formatCount, joinClass } from "./text.ts";

export type CountProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  value: number;
};

export function Count(props: CountProps) {
  const { value, className, ...rest } = props;
  return (
    <span {...rest} className={joinClass("ui-count", className)}>
      {formatCount(value)}
    </span>
  );
}
