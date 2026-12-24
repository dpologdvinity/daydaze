// Shared photo request, used by the HUD before the camera capture module loads.
import { playSoundFile } from "../../audio/soundFiles.ts";
import { createStore } from "../rooms/shared/store.ts";

/** A pending snapshot: the overlay's button bumps `n`, the scene takes it. */
export const photoRequest = createStore({ n: 0, place: "" });

export function takePhoto(place: string) {
  void playSoundFile("camera");
  photoRequest.set({ n: photoRequest.get().n + 1, place });
}
