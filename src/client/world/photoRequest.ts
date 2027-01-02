// Shared photo request, used by the HUD before the camera capture module loads.
import type { PhotoContext } from "../../game/photo/photoAssignments.ts";
import { playSoundFile } from "../../audio/soundFiles.ts";
import { createStore } from "../rooms/shared/store.ts";

/** A pending snapshot: the overlay's button bumps `n`, the scene takes it. */
export const photoRequest = createStore<{
  n: number;
  place: string;
  complete: (() => void) | null;
  exclusive: boolean;
  cancelled: boolean;
}>({ n: 0, place: "", complete: null, exclusive: false, cancelled: false });

/** Request a normal snapshot unless a challenge already owns the pending capture. */
export function takePhoto(
  place: string,
  context?: PhotoContext,
  onCapture?: (shot: PhotoContext) => void,
) {
  if (photoRequest.get().exclusive) return;
  void playSoundFile("camera");
  photoRequest.set({
    n: photoRequest.get().n + 1,
    place,
    complete: context && onCapture ? () => onCapture(context) : null,
    exclusive: false,
    cancelled: false,
  });
}

/** A challenge capture owns the single pending slot until capture or cancellation.
 * Ordinary photo requests cannot erase its completion callback in the meantime. */
export function takeExclusivePhoto(
  place: string,
  context: PhotoContext,
  onCapture: (shot: PhotoContext) => void,
): () => void {
  if (photoRequest.get().exclusive) return () => {};
  void playSoundFile("camera");
  const n = photoRequest.get().n + 1;
  photoRequest.set({
    n,
    place,
    complete: () => onCapture(context),
    exclusive: true,
    cancelled: false,
  });
  return () => {
    const pending = photoRequest.get();
    if (pending.n === n && pending.exclusive)
      photoRequest.set({ complete: null, exclusive: false, cancelled: true });
  };
}

/** The scene consumes only its own request, releasing the exclusive slot. */
export function clearPhotoRequest(n: number): void {
  if (photoRequest.get().n === n)
    photoRequest.set({ complete: null, exclusive: false });
}
