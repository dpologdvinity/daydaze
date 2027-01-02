// Procedural cake preview built from the player's five bounded presets.
// The shaded sides, tier spacing, piping and decorations need no image asset.
import {
  describeCake,
  type CakeDesign,
} from "../../../../../game/hobbies/cakeDesign.ts";

const COLORS: Record<CakeDesign["frosting"], string> = {
  vanilla: "#f4dfb7",
  berry: "#de83a5",
  ube: "#9d75cd",
  cocoa: "#98654f",
};
const LEVELS: Record<CakeDesign["layers"], number> = {
  one: 1,
  two: 2,
  three: 3,
};

export function CakePreview({ design }: { design: CakeDesign }) {
  const layers = LEVELS[design.layers];
  return (
    <div
      className={`cake-preview cake-${design.shape}`}
      role="img"
      aria-label={describeCake(design)}
    >
      <div className="cake-pedestal" aria-hidden="true">
        <div className="cake-stack">
          {Array.from({ length: layers }, (_, index) => (
            <div
              className={`cake-tier cake-piping-${design.piping}`}
              key={index}
              style={{
                width: `${100 - index * 23}%`,
                backgroundColor: COLORS[design.frosting],
              }}
            >
              {index === layers - 1 && design.topping !== "none" && (
                <div
                  className={`cake-toppings cake-topping-${design.topping.replaceAll(" ", "-")}`}
                >
                  {Array.from({ length: 5 }, (_, number) => (
                    <span key={number} />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="cake-stand" />
      </div>
    </div>
  );
}
