// An error boundary for a model or image that may fail to load (a missing file,
// a garbled WebP or GLB). Suspense covers only the wait: a failed load throws
// to the app's reload boundary and unmounts the game, so wrap each Meshy asset
// in this, around its Suspense, and the scene carries on with `fallback`.
// Used by the shared prop, image and venue pieces across `src/client/rooms/`.

import { Component, Suspense, type JSX, type ReactNode } from "react";

/**
 * Renders `children`, or `fallback` (default nothing) once anything below
 * throws. The failed state is sticky: it never resets, so a boundary whose
 * child later gets a working URL must be remounted (change its `key`).
 */
export class AssetBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: Error) {
    console.warn("an asset could not be loaded", error);
  }
  override render() {
    return this.state.failed
      ? (this.props.fallback ?? null)
      : this.props.children;
  }
}

/** Wraps an async asset in both `AssetBoundary` and `Suspense` with the same `fallback`. */
export function AssetSlot({
  children,
  fallback = null,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}): JSX.Element {
  return (
    <AssetBoundary fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </AssetBoundary>
  );
}
