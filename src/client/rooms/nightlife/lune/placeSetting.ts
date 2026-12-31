// Lune's table-for-two cutlery layout. Diners sit at z = tz + side * 0.24 and
// face each other along z, so the left/right of one is the mirror of the
// other: the x offsets below are multiplied by `side` (-1 or 1).

/** Table-local x offsets (meters) of one diner's place setting. */
export function settingOffsets(side: -1 | 1) {
  return {
    napkin: -0.24 * side,
    fork: -0.15 * side,
    knife: 0.15 * side,
    glasses: [0.17 * side, 0.27 * side],
  };
}
