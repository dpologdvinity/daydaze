// Earned pet portrait accessories are cosmetic and scoped to each adoption.
import assert from "node:assert/strict";
import test from "node:test";
import { adopt, validatePet } from "../venues/outdoors/pet.ts";
import {
  cleanPetAccessory,
  equipPetAccessory,
  petPortraitUnlocked,
  PET_ACCESSORIES,
  petAccessoryUnlocked,
} from "./petAccessories.ts";
import {
  EMPTY_TRAINING,
  mergeUploadedPet,
  mergePetRecords,
} from "./petTraining.ts";

test("accessories unlock progressively and a portrait requires one completed show", () => {
  assert.equal(petPortraitUnlocked(EMPTY_TRAINING), false);
  for (const accessory of PET_ACCESSORIES) {
    const training = { ...EMPTY_TRAINING, shows: 1, bestShow: accessory.score };
    assert.equal(petPortraitUnlocked(training), true);
    assert.equal(petAccessoryUnlocked(training, accessory.id), true);
    assert.equal(
      petAccessoryUnlocked({ ...training, shows: 0 }, accessory.id),
      false,
    );
    if (accessory.score > 0)
      assert.equal(
        petAccessoryUnlocked(
          { ...training, bestShow: accessory.score - 1 },
          accessory.id,
        ),
        false,
      );
  }
  assert.equal(petAccessoryUnlocked(EMPTY_TRAINING, "unknown"), false);
});

test("equipment validates membership and unlocks, with an explicit unequip", () => {
  const adopted = adopt("rabbit", "Mochi", 1);
  assert.ok(adopted);
  assert.equal(equipPetAccessory(adopted, "ribbon"), adopted);
  assert.equal(equipPetAccessory(adopted, null), adopted);
  const pet = {
    ...adopted,
    training: { ...adopted.training, shows: 1, bestShow: 100 },
  };
  const styled = equipPetAccessory(pet, "ribbon");
  assert.equal(styled.accessory, "ribbon");
  assert.equal(equipPetAccessory(styled, "ribbon"), styled);
  assert.equal(equipPetAccessory(styled, "fake"), styled);
  assert.equal(equipPetAccessory(styled, null).accessory, null);
  assert.equal(cleanPetAccessory(null, pet.training), null);
  assert.equal(cleanPetAccessory("fake", pet.training), undefined);
  assert.equal(cleanPetAccessory("ribbon", EMPTY_TRAINING), undefined);
  assert.deepEqual(validatePet(styled), styled);
  assert.equal(
    validatePet({ ...adopted, accessory: "ribbon" })?.accessory,
    undefined,
  );
});

test("old snapshots preserve the existing accessory and explicit removal remains saved", () => {
  const adopted = adopt("cat", "Mochi", 2);
  assert.ok(adopted);
  const trained = {
    ...adopted,
    training: { ...adopted.training, shows: 1, bestShow: 95 },
  };
  const styled = equipPetAccessory(trained, "ribbon");
  assert.equal(
    mergeUploadedPet(styled, trained, () => false)?.accessory,
    "ribbon",
  );
  assert.equal(
    mergeUploadedPet(styled, equipPetAccessory(styled, null), () => false)
      ?.accessory,
    null,
  );
  assert.equal(mergePetRecords(trained, styled)?.accessory, "ribbon");
  assert.equal(
    mergePetRecords(equipPetAccessory(styled, null), styled)?.accessory,
    null,
  );
  assert.equal(
    mergePetRecords(adopt("cat", "Mochi", 3), styled)?.accessory,
    undefined,
  );
});
