/**
 * Set while a room drives the camera itself (a bowling lane's shot, say), so
 * CameraRig's orbit stands down; cleared when it hands the view back.
 */
export const cameraHold: { by: string | null } = { by: null };

/** A room takes over while active and only releases its own hold when idle. */
export function setCameraHold(owner: string, active: boolean): void {
  if (active) cameraHold.by = owner;
  else if (cameraHold.by === owner) cameraHold.by = null;
}
