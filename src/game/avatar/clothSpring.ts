// Two angular links for avatar secondary motion, used by the client to drive
// garment panels and ponytail bones. The fixed-step damped Verlet integration
// needs no renderer state and allocates nothing during stepping.

const STEP = 1 / 120;
const MAX_ELAPSED = 0.1;
const DAMPING = 0.94;
const STIFFNESS = 0.018;
const limit = (value: number) => Math.max(-1, Math.min(1, value));

/** A bounded, two-link spring. Values are normalized against the part's
 * allowed travel; the second link follows the first with a little more lag. */
export class ClothSpring {
  middle = 0;
  tip = 0;
  private previousMiddle = 0;
  private previousTip = 0;
  private elapsed = 0;

  /** Drops stored velocity as well as displacement (e.g. on sitting down). */
  reset(): void {
    this.middle = this.tip = this.previousMiddle = this.previousTip = 0;
    this.elapsed = 0;
  }

  /** Advances toward a signed target, with a bounded catch-up after a stall. */
  step(dt: number, target: number): void {
    if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(target)) return;
    this.elapsed += Math.min(dt, MAX_ELAPSED);
    const driven = limit(target);
    while (this.elapsed >= STEP) {
      this.elapsed -= STEP;
      const middle = limit(
        this.middle +
          (this.middle - this.previousMiddle) * DAMPING +
          (driven - this.middle) * STIFFNESS,
      );
      const tip = limit(
        this.tip +
          (this.tip - this.previousTip) * DAMPING +
          (middle - this.tip) * STIFFNESS,
      );
      this.previousMiddle = this.middle;
      this.previousTip = this.tip;
      this.middle = middle;
      this.tip = tip;
    }
  }
}
