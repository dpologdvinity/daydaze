// Groups that can catch a Water Park jet in the local scene.
import { useLayoutEffect, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import type { Group, Scene } from "three";

type Target = { group: Group; bottom: number; top: number };
const targets = new WeakMap<Scene, Set<Target>>();
export const jetTargets = (scene: Scene): ReadonlySet<Target> | undefined =>
  targets.get(scene);

/** Register the currently visible portion of a doll, relative to its root. */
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
