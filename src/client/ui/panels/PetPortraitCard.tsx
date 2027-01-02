// The collectible pet portrait displayed in the care, show and Collections
// panels. Original flat badge art distinguishes all shipped pet species and
// shows the selected earned accessory without another loaded world model.
import type { JSX } from "react";
import {
  PET_ACCESSORIES,
  petAccessoryUnlocked,
  petPortraitUnlocked,
  type PetAccessory,
} from "../../../game/hobbies/petAccessories.ts";
import {
  PET_LABEL,
  type PetKind,
  type PetSave,
} from "../../../game/venues/outdoors/pet.ts";

const COATS: Record<PetKind, { main: string; accent: string; ears: string }> = {
  husky: { main: "#a7b4bf", accent: "#edf0ee", ears: "#465b72" },
  shibainu: { main: "#d69852", accent: "#f6dfb3", ears: "#b36a36" },
  labrador: { main: "#cba46d", accent: "#dfba87", ears: "#946d43" },
  cat: { main: "#b7a3bb", accent: "#e9dbe9", ears: "#886b8c" },
  rabbit: { main: "#e6dacf", accent: "#fff0df", ears: "#c8a6a0" },
};

/** Silhouettes and small accessory shapes form the portrait's artwork. */
function PortraitArt({ pet }: { pet: PetSave }): JSX.Element {
  const coat = COATS[pet.kind];
  const rabbit = pet.kind === "rabbit";
  const lab = pet.kind === "labrador";
  const cat = pet.kind === "cat";
  const accessory = PET_ACCESSORIES.find((entry) => entry.id === pet.accessory);
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label={`${pet.name} portrait`}>
      <rect width="120" height="120" rx="10" fill="#263d48" />
      <circle cx="60" cy="56" r="47" fill="#3c6670" />
      <circle
        cx="60"
        cy="56"
        r="44"
        fill="none"
        stroke="#94c6bc"
        strokeWidth="1"
      />
      <path d="M8 92 Q37 72 60 90 Q86 72 112 92 V112 H8Z" fill="#20333b" />
      <ellipse cx="60" cy="103" rx="31" ry="25" fill={coat.main} />
      {rabbit ? (
        <g fill={coat.main} stroke={coat.ears} strokeWidth="2">
          <ellipse
            cx="47"
            cy="25"
            rx="10"
            ry="22"
            transform="rotate(-12 47 25)"
          />
          <ellipse
            cx="73"
            cy="25"
            rx="10"
            ry="22"
            transform="rotate(12 73 25)"
          />
          <path
            d="M46 15 L49 35 M74 15 L71 35"
            stroke="#be8190"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      ) : lab ? (
        <g fill={coat.ears}>
          <ellipse
            cx="31"
            cy="54"
            rx="13"
            ry="22"
            transform="rotate(17 31 54)"
          />
          <ellipse
            cx="89"
            cy="54"
            rx="13"
            ry="22"
            transform="rotate(-17 89 54)"
          />
        </g>
      ) : (
        <g fill={coat.ears}>
          <path d="M29 55 L30 18 Q33 12 54 43Z M91 55 L90 18 Q87 12 66 43Z" />
          <path d="M35 39 L35 27 L48 43 M85 39 L85 27 L72 43" fill="#d3a19c" />
        </g>
      )}
      <ellipse
        cx="60"
        cy="62"
        rx={rabbit ? "28" : "32"}
        ry="29"
        fill={coat.main}
      />
      <path
        d="M38 68 Q40 57 53 61 L60 65 L67 61 Q80 57 82 68 Q86 87 60 89 Q34 87 38 68Z"
        fill={coat.accent}
      />
      <ellipse cx="47" cy="58" rx="3.4" ry="4.5" fill="#232a30" />
      <ellipse cx="73" cy="58" rx="3.4" ry="4.5" fill="#232a30" />
      <circle cx="48" cy="57" r="1.1" fill="#fff" />
      <circle cx="74" cy="57" r="1.1" fill="#fff" />
      <path
        d="M55 68 Q60 65 65 68 L60 73Z"
        fill={rabbit || cat ? "#a66f7c" : "#30363d"}
      />
      <path
        d="M60 73 V77 M53 78 Q56 81 60 77 Q64 81 67 78"
        fill="none"
        stroke="#6f6262"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      {cat && (
        <path
          d="M41 71 L28 68 M41 75 L27 75 M79 71 L92 68 M79 75 L93 75"
          stroke="#806d87"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      )}
      {accessory && (
        <g fill={accessory.color} stroke="#2b3e46" strokeWidth="1">
          <path d="M43 94 L59 97 L77 94 L72 111 L60 104 L48 111Z" />
          <circle cx="60" cy="99" r="6" />
          {accessory.score >= 80 && (
            <path
              d="M60 94 L62 98 L67 99 L63 102 L64 107 L60 104 L56 107 L57 102 L53 99 L58 98Z"
              fill="#fff6d8"
            />
          )}
        </g>
      )}
      <circle cx="17" cy="20" r="2" fill="#b6d0b8" />
      <circle cx="102" cy="33" r="1.8" fill="#b6d0b8" />
    </svg>
  );
}

/** Read-only in Collections; the care and show panels may equip an earned style. */
export function PetPortraitCard({
  pet,
  onEquip,
}: {
  pet: PetSave;
  onEquip?: (id: PetAccessory | null) => void;
}): JSX.Element {
  if (!petPortraitUnlocked(pet.training))
    return (
      <p className="game-call">
        Complete a show to earn {pet.name}'s portrait and Garden ribbon.
      </p>
    );
  const equipped = PET_ACCESSORIES.find((entry) => entry.id === pet.accessory);
  return (
    <section
      className="pet-portrait-card"
      aria-label="Pet portrait and accessories"
    >
      <figure>
        <PortraitArt pet={pet} />
        <figcaption>
          <strong>{pet.name}</strong>
          <span>
            {PET_LABEL[pet.kind]} · {equipped?.label ?? "No accessory"}
          </span>
        </figcaption>
      </figure>
      <div
        className="pet-accessory-list"
        role="group"
        aria-label="Portrait accessories"
      >
        {onEquip && (
          <button
            type="button"
            aria-pressed={!pet.accessory}
            onClick={() => onEquip(null)}
          >
            None
          </button>
        )}
        {PET_ACCESSORIES.map((entry) => {
          const unlocked = petAccessoryUnlocked(pet.training, entry.id);
          const label = unlocked
            ? entry.label
            : `${entry.label} · ${entry.score}+`;
          return onEquip ? (
            <button
              key={entry.id}
              type="button"
              disabled={!unlocked}
              aria-pressed={pet.accessory === entry.id}
              onClick={() => onEquip(entry.id)}
            >
              {label}
            </button>
          ) : (
            <span key={entry.id} data-earned={unlocked}>
              {label}
            </span>
          );
        })}
      </div>
    </section>
  );
}
