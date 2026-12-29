// Lets a room take over the camera from CameraRig (see CameraRig's orbit gate).

/**
 * Set while a room drives the camera itself (the surf shack's ride, the
 * catwalk's shot), so CameraRig's orbit stands down; `by` names the owner and is
 * null when the view is handed back. Only the owner should clear it.
 */
export const cameraHold: { by: string | null } = { by: null };
