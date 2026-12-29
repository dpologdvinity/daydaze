// What the Plaza bar front shows at each age tier (BarFront.tsx): a neon
// martini and two counter cocktails at the adult tier (ADULT_OK,
// src/client/adult.ts), a neon soda cup and an empty counter at 13+. A pure
// list so a test can check the tiers without building meshes.

/** One piece of the bar front, in the bar's local frame. */
export type BarFrontPart =
  | { readonly kind: "martini-neon"; readonly position: V3 }
  | {
      readonly kind: "cocktail";
      readonly position: V3;
      readonly scale: number;
    }
  | { readonly kind: "soda-neon"; readonly position: V3 };

type V3 = readonly [number, number, number];

/** The neon sign's spot, shared by the martini and its soda stand-in. */
const SIGN_AT: V3 = [1.55, 3.0, 0.08];

/** The parts to draw for the tier; `adult` is ADULT_OK. */
export function barFrontParts(adult: boolean): readonly BarFrontPart[] {
  return adult
    ? [
        { kind: "martini-neon", position: SIGN_AT },
        { kind: "cocktail", position: [-1.6, 0.46, 0.12], scale: 1.3 },
        { kind: "cocktail", position: [-1.2, 0.46, 0.12], scale: 1.1 },
      ]
    : [{ kind: "soda-neon", position: SIGN_AT }];
}
