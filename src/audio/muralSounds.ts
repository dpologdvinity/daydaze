// A quiet aerosol stencil hiss, made through the same shared SFX bus as the
// world's other procedural interaction sounds. No recording or music needed.
import { burst, sfx } from "./worldSounds.ts";

export function playMuralSpray(): boolean {
  const out = sfx();
  if (!out) return false;
  burst(out.ctx, out.dest, "bandpass", 3900, 0.06, 0.16, 0, 0.8);
  return true;
}
