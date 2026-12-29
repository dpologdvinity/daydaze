// The kit panel: a glass frame with a serif title, an optional close icon
// button, a scrolling body and an optional footer. `closeLabel` is required
// whenever `onClose` is given, so "Close dressing room" and the other close
// names stay word for word.
import { useId, type HTMLAttributes, type ReactNode, type Ref } from "react";
import { Button } from "./Button.tsx";
import { joinClass } from "./text.ts";

// A close button needs its accessible name: `onClose` and `closeLabel` come as a pair.
type Close =
  | { onClose?: undefined; closeLabel?: undefined }
  | { onClose: () => void; closeLabel: string };

export type PanelProps = Omit<HTMLAttributes<HTMLElement>, "title"> &
  Close & {
    /** Heading text; also names the section unless `aria-label` is given. */
    title: string;
    /** Ref to the root `<section>` (a plain prop: React 19 passes `ref` through). */
    ref?: Ref<HTMLElement>;
    /** Ref to the `<h2>`, which has tabIndex -1 so callers can move focus to it. */
    titleRef?: Ref<HTMLHeadingElement>;
    /** Optional content under the body, outside the scrolling area. */
    footer?: ReactNode;
  };

// The close X (same path as `CloseIcon` in ../icons.tsx), kept local so the kit has no dependency on it.
function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

/** A titled section; `aria-label` in the props overrides the title as its name. */
export function Panel(props: PanelProps) {
  const {
    title,
    titleRef,
    footer,
    onClose,
    closeLabel,
    className,
    children,
    ...rest
  } = props;
  const titleId = useId();
  return (
    <section
      aria-labelledby={rest["aria-label"] ? undefined : titleId}
      {...rest}
      className={joinClass("ui-panel", className)}
    >
      <header className="ui-panel-head">
        <h2
          ref={titleRef}
          tabIndex={-1}
          id={titleId}
          className="ui-panel-title"
        >
          {title}
        </h2>
        {onClose && (
          <Button variant="icon" aria-label={closeLabel} onClick={onClose}>
            <CloseIcon />
          </Button>
        )}
      </header>
      <div className="ui-panel-body">{children}</div>
      {footer && <footer className="ui-panel-foot">{footer}</footer>}
    </section>
  );
}
