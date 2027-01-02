# Injury and hospital consequences

Status: implemented (PR #683; rules in `src/game/social/injury.ts`, HUD in
`src/client/ui/hud/InjuryHud.tsx`, the Daydaze Hospital room in
`src/client/rooms/civic/Hospital.tsx`)

Serious impacts can leave the player temporarily injured on both age tiers.
Injury is non-graphic: movement slows and a visible recovery is shown. Minor
bumps and ordinary stumbles stay cosmetic. A hospital in the city offers care
for a small coin fee; players who cannot pay must still be able to recover.

Injury uses a validated wall-clock deadline so it survives reloads and ends
without requiring a continuously open game. Repeated serious impacts extend
recovery rather than stacking fees or creating permanent penalties. Treatment
charges once and shortens the remaining time. The player can leave at any time.
A hospital room needs the complete room registration and an exit to the city.

The alternatives were automatic hospital transport and voluntary treatment.
Voluntary treatment preserves the open-city flow and avoids trapping a player
without coins. Collision thresholds should use the existing severity reports;
Hard falls and traffic impacts can cause injury. Ordinary sidewalk trips and
skatepark bails stay cosmetic because their existing events carry no severity.
There is no fight mechanic yet; a future serious fight can use the same injury
entry point. Tests cover thresholds, save
validation, repeated injury, treatment, insufficient funds and expiry. Browser
checks cover reaching the hospital, paying, movement and recovery after reload.
