// What stands on the hotel pool deck's fire table (build.ts): champagne and a
// spritz at the adult tier (ADULT_OK, src/client/adult.ts), a cola and a glass
// of water at 13+. A pure list so a test can check the tiers without building
// the deck's meshes.

/** One drink: its glass, liquid color and offset from the table's center. */
export interface FireTableDrink {
  readonly glass: "coupe" | "tumbler";
  readonly liquid: string;
  readonly dx: number;
  readonly dz: number;
}

/** The drinks on the fire table for the tier; `adult` is ADULT_OK. */
export function fireTableDrinks(adult: boolean): readonly FireTableDrink[] {
  return adult
    ? [
        { glass: "coupe", liquid: "#e8d890", dx: -0.35, dz: 0.2 },
        { glass: "tumbler", liquid: "#e07a6a", dx: 0.35, dz: -0.15 },
      ]
    : [
        { glass: "tumbler", liquid: "#3a2418", dx: -0.35, dz: 0.2 },
        { glass: "tumbler", liquid: "#cfe8f0", dx: 0.35, dz: -0.15 },
      ];
}
