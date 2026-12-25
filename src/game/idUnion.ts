// A dependency-free ordered set union for id lists. Kept apart from the
// features that use it so save-sync merges can share it without import cycles.

/** Append the ids `incoming` has and `current` lacks; same array if none. */
export function unionIds<T extends string>(
  current: T[],
  incoming: readonly T[],
): T[] {
  const added = incoming.filter((id) => !current.includes(id));
  return added.length ? [...new Set([...current, ...added])] : current;
}
