// Timing for the haunted corridor and runway photographers' light effects.

/** Every camera shares the same two short flash windows each second. */
export function cameraFlashSlot(seconds: number): number | null {
  const slot = Math.floor(seconds * 2);
  return seconds < slot / 2 + 0.1 ? slot : null;
}

/** One soft green pulse per second, or a steady light under reduced motion. */
export function hauntGreenIntensity(seconds: number, calm: boolean): number {
  return calm ? 2.4 : 2.4 - 1.2 * Math.cos(seconds * 2 * Math.PI);
}
