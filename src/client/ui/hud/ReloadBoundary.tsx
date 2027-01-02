// The last line of defense around the whole game: a part that fails to load
// (a deploy deleted the chunk an open tab points at, and main.tsx's one
// automatic reload is spent) or throws while rendering would otherwise
// unmount everything and leave a blank page. This shows a card with a
// Reload button instead. Wrapped around one lazy panel, it keeps a failed
// download from taking the game down with it; the optional Continue button
// lets that panel's caller finish what it was doing without the panel.

import { Card, Button } from "../kit/index.ts";
import { Component, Suspense, type ReactNode } from "react";

/**
 * Error boundary: once a child throws (render error or a failed lazy import),
 * it stays on the card until the boundary itself unmounts. `onContinue`, when
 * given, adds a Continue button and a close icon that call it.
 */
export class ReloadBoundary extends Component<
  {
    children: ReactNode;
    onContinue?: (() => void) | undefined;
    fallback?: ReactNode;
  },
  { failed: boolean }
> {
  override state = { failed: false };
  // React calls this on a child error, before the next render.
  static getDerivedStateFromError() {
    return { failed: true };
  }
  // Log the cause so a failed chunk or a render bug is visible in the console.
  override componentDidCatch(error: Error) {
    console.error("A part of Daydaze failed to load or render", error);
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        {this.props.fallback}
        <Card
          title="Unable to load"
          className="update-prompt reload-prompt"
          role="alert"
          {...(this.props.onContinue
            ? {
                onClose: this.props.onContinue,
                closeLabel: "Close error message",
              }
            : {})}
        >
          <span>Part of Daydaze didn&apos;t load.</span>
          {/* A full page reload: fetches the current chunk names after a deploy. */}
          <Button type="button" onClick={() => location.reload()}>
            Reload
          </Button>
          {this.props.onContinue && (
            <Button type="button" onClick={this.props.onContinue}>
              Continue
            </Button>
          )}
        </Card>
      </>
    );
  }
}

/** One lazy panel behind its own boundary and Suspense: a failed download
 * shows the card for this panel alone, and clears when the panel unmounts.
 * Critical content (such as the venue heading) can stay available both during
 * loading and if the chunk fails. */
export function LazyPanel({
  children,
  onContinue,
  fallback = null,
}: {
  children: ReactNode;
  onContinue?: () => void;
  fallback?: ReactNode;
}) {
  return (
    <ReloadBoundary onContinue={onContinue} fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </ReloadBoundary>
  );
}
