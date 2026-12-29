// The dock's contextual actions: in the city up to five buttons (the El to
// each other station, a taxi, your car, a seat) crowded the bottom of the
// screen. This ranks them, shows the first few in the action bar (the first is
// the primary) and folds the rest into a "More actions" menu. Pure: the React
// side (ui/ActionDock.tsx) only registers the actions and draws the result.

/** One contextual action: a stable id and where it ranks (lower is first). */
export type DockAction = { readonly id: string; readonly priority: number };

/** The primary action (the lowest priority number; ties keep the order given),
 * or null when there are none, and the others in priority order. */
export function splitActions<T extends DockAction>(
  actions: readonly T[],
): { primary: T | null; more: T[] } {
  // a stable sort: equal priorities stay in registration order
  const ranked = actions
    .map((action, order) => ({ action, order }))
    .sort((x, y) => x.action.priority - y.action.priority || x.order - y.order)
    .map((x) => x.action);
  const [primary = null, ...more] = ranked;
  return { primary, more };
}

/** Actions the bar shows before it folds the rest into "More actions": three
 * on a desktop, two on a phone (where a bar of three would not fit). */
export function dockSlots(phone: boolean): number {
  return phone ? 2 : 3;
}

/** The ranked actions split for the bar: the first `slots` in priority order
 * (the first of them is the primary) and the others for the More menu. A
 * slot count below one still shows the primary, so the bar is never empty
 * while an action exists. */
export function layoutActions<T extends DockAction>(
  actions: readonly T[],
  slots: number,
): { shown: T[]; more: T[] } {
  const { primary, more } = splitActions(actions);
  const ranked = primary ? [primary, ...more] : [];
  const keep = Math.max(1, Math.trunc(slots));
  return { shown: ranked.slice(0, keep), more: ranked.slice(keep) };
}
