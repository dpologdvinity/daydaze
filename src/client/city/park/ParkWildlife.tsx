// The park's wandering animals (game/city/park/parkWildlife.ts), reusing the zoo's
// WanderingCreature. They exist only while the player is near the park, so
// the city's draw budget elsewhere is untouched; the textured doe is skipped
// on the low tier. CityScene mounts this outside its big park Suspense, and the
// models load behind their own boundary here: the count in canvas[data-wildlife]
// then never waits on the trees, furniture or crowds (nor the models), which
// under a loaded CI shard took minutes.

import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useState, type JSX } from "react";
import {
  wildlifeFor,
  WILDLIFE_Y,
  wildlifeNear,
} from "../../../game/city/park/parkWildlife.ts";
import { WanderingCreature } from "../../creatures/Wanderer.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { useDetail } from "../../world/quality.ts";

/** The park's animals, mounted only near the park (`wildlifeNear`); `tier` thins the set on low. */
export function ParkWildlife({
  player,
}: {
  player: Player;
}): JSX.Element | null {
  const tier = useDetail();
  const canvas = useThree((s) => s.gl.domElement);
  const [near, setNear] = useState(false);
  useFrame(() => {
    const now = wildlifeNear(player.pos.x, player.pos.z);
    if (now !== near) setNear(now);
  });
  const shown = near ? wildlifeFor(tier) : [];
  // how many animals are drawn, for the browser tests
  useEffect(() => {
    canvas.dataset.wildlife = String(shown.length);
    return () => {
      delete canvas.dataset.wildlife;
    };
  }, [canvas, shown.length]);
  if (!near) return null;
  return (
    <Suspense fallback={null}>
      {shown.map((w, i) => (
        <WanderingCreature
          key={i}
          kind={w.kind}
          pen={w.pen}
          speed={w.speed}
          phase={w.phase}
          dir={w.dir}
          y={WILDLIFE_Y}
          player={player}
        />
      ))}
    </Suspense>
  );
}
