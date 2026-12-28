// Shared photo request, used by the HUD before the camera capture module loads.
import type { PhotoContext } from "../../game/photo/photoAssignments.ts";
import { playSoundFile } from "../../audio/soundFiles.ts";
import { createStore } from "../rooms/shared/store.ts";

/** A pending snapshot: the overlay's button bumps `n`, the scene takes it. */
export const photoRequest = createStore<{
  n: number;
  place: string;
  complete: (() => void) | null;
}>({ n: 0, place: "", complete: null });

export function takePhoto(
  place: string,
  context?: PhotoContext,
  onCapture?: (shot: PhotoContext) => void,
) {
  void playSoundFile("camera");
  photoRequest.set({
    n: photoRequest.get().n + 1,
    place,
    complete: context && onCapture ? () => onCapture(context) : null,
  });
}
