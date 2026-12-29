// Groups that can catch a Water Park jet in the local scene: dolls in the pool
// (the swimmers in `./Locals.tsx`) register here, and the water-gun jet
// (`./WaterGuns.tsx`) tests its arc against them each frame. The registry is
// per three.js scene, so a second scene (such as the city) cannot see them.
import { useLayoutEffect, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import type { Group, Scene } from "three";

/** A hittable doll: its root group and the vertical slice (meters above the
 * group's origin) that is above water and can be hit. */
type Target = { group: Group; bottom: number; top: number };
const targets = new WeakMap<Scene, Set<Target>>();
/** The registered targets in `scene`, if any have ever registered. */
export const jetTargets = (scene: Scene): ReadonlySet<Target> | undefined =>
  targets.get(scene);

/** Registers the visible portion (`bottom` to `top`, relative to the doll's
 * root) of the group in `ref` while `enabled`, and removes it on cleanup. */
export function useJetTarget(
  ref: RefObject<Group | null>,
  enabled: boolean,
  bottom: number,
  top: number,
) {
  const scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    const group = ref.current;
    if (!enabled || !group) return;
    let set = targets.get(scene);
    if (!set) {
      set = new Set();
      targets.set(scene, set);
    }
    const target = { group, bottom, top };
    set.add(target);
    return () => {
      set.delete(target);
    };
  }, [scene, ref, enabled, bottom, top]);
}
