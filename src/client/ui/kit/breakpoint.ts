// The phone-layout decision shared by the kit and the stylesheet: a viewport
// 720 px wide or narrower, or a coarse pointer (a finger), gets the phone
// layout. Pure, so the Node test runner covers it; `Sheet` reads the browser.

/** Widest viewport, in CSS pixels, that still gets the phone layout. */
export const PHONE_MAX_WIDTH = 720;

/** True when the phone layout applies: narrow viewport or a coarse pointer. */
export function isPhoneLayout(
  viewportWidth: number,
  coarsePointer: boolean,
): boolean {
  return coarsePointer || viewportWidth <= PHONE_MAX_WIDTH;
}
