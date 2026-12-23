// Weekly staffed-service hours on the shared city clock. Closing is exclusive.
type Window = readonly [days: readonly number[], start: number, end: number];
const daily = [0, 1, 2, 3, 4, 5, 6];
const weekday = [1, 2, 3, 4, 5];
const weekend = [0, 6];
const retail: readonly Window[] = [[daily, 10, 20]];
const HOURS = {
  "ice-cream": [[daily, 10, 20]],
  pretzel: [[daily, 10, 21]],
  churro: [[daily, 10, 21]],
  "hot-dog": [[daily, 11, 24]],
  halal: [[daily, 11, 24]],
  "night-market": [[daily, 17, 25]],
  patisserie: [[[0, 2, 3, 4, 5, 6], 8, 18]],
  "boba-matcha": [
    [[1, 2, 3, 4], 11, 21],
    [[5, 6, 0], 11, 23],
  ],
  "espresso-lab": [
    [weekday, 7, 18],
    [weekend, 8, 17],
  ],
  market: [[daily, 6, 24]],
  florist: [
    [[1, 2, 3, 4, 5, 6], 8, 18],
    [[0], 9, 15],
  ],
  salon: [[[0, 2, 3, 4, 5, 6], 10, 20]],
  bookshop: retail,
  "video-store": retail,
  "skate-diner": [
    [[0, 1, 2, 3, 4], 11, 23],
    [[5, 6], 11, 26],
  ],
  "kamayan-hall": [[daily, 11, 23]],
  "ramen-shop": [[daily, 11, 23]],
  "halo-halo-cafe": [[daily, 11, 21]],
  galleria: [[daily, 10, 22]],
  "thrift-temple": retail,
  piercing: retail,
  "vinyl-vault": retail,
  dealership: retail,
  "green-haze": [[daily, 10, 22]],
} satisfies Record<string, readonly Window[]>;

export type ServiceId = keyof typeof HOURS;
export function isServiceId(id: string | undefined): id is ServiceId {
  return id !== undefined && Object.hasOwn(HOURS, id);
}
export function serviceOpen(id: ServiceId, day: number, hour: number): boolean {
  const previous = (day + 6) % 7;
  const windows: readonly Window[] = HOURS[id];
  for (const [days, start, end] of windows) {
    if (days.includes(day) && hour >= start && hour < end) return true;
    if (end > 24 && days.includes(previous) && hour < end - 24) return true;
  }
  return false;
}
export function nextOpening(
  id: ServiceId,
  day: number,
  hour: number,
): { weekday: number; hour: number } {
  const windows: readonly Window[] = HOURS[id];
  let earliest = Infinity;
  for (let offset = 0; offset <= 7; offset++) {
    const weekday = (day + offset) % 7;
    for (const [days, start] of windows) {
      const until = offset * 24 + start - hour;
      if (days.includes(weekday) && until >= 0)
        earliest = Math.min(earliest, until);
    }
  }
  const next = hour + earliest;
  return { weekday: (day + Math.floor(next / 24)) % 7, hour: next % 24 };
}
