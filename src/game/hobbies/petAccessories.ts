// Cosmetic portrait accessories earned through the existing pet show grades.
// They have no prize multiplier or trade value and never decay while away.
// Only the permanent show grades are needed for cosmetic eligibility.
type ShowRecord = { shows: number; bestShow: number };

/** Every accessory is a permanent show milestone; legacy ribbons qualify too. */
export const PET_ACCESSORIES = [
  { id: "ribbon", label: "Garden ribbon", score: 0, color: "#62b4a5" },
  { id: "rose-bow", label: "Rose bow", score: 60, color: "#d77f93" },
  {
    id: "silver-rosette",
    label: "Silver rosette",
    score: 80,
    color: "#b1c4d5",
  },
  { id: "gold-rosette", label: "Gold rosette", score: 95, color: "#e6b761" },
] as const;
export type PetAccessory = (typeof PET_ACCESSORIES)[number]["id"];

/** One completed show awards the portrait and the participation ribbon. */
export function petPortraitUnlocked(training: ShowRecord): boolean {
  return training.shows > 0;
}

/** Unknown IDs and locked styles are never equipable. */
export function petAccessoryUnlocked(
  training: ShowRecord,
  id: unknown,
): boolean {
  return (
    petPortraitUnlocked(training) &&
    PET_ACCESSORIES.some(
      (entry) => entry.id === id && training.bestShow >= entry.score,
    )
  );
}

/** Explicit null means unequipped; undefined is absent/invalid legacy data. */
export function cleanPetAccessory(
  value: unknown,
  training: ShowRecord,
): PetAccessory | null | undefined {
  if (value === null) return null;
  return PET_ACCESSORIES.find(
    (entry) => entry.id === value && petAccessoryUnlocked(training, entry.id),
  )?.id;
}

/** Selects an earned accessory for the portrait, without spending anything. */
export function equipPetAccessory<
  T extends { training: ShowRecord; accessory?: PetAccessory | null },
>(pet: T, id: unknown): T {
  const accessory = cleanPetAccessory(id, pet.training);
  if (accessory === undefined || accessory === (pet.accessory ?? null))
    return pet;
  return { ...pet, accessory };
}
