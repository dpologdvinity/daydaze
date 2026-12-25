// Distance attenuation for the ice cream truck's recorded music-box jingle.
export function jingleLevel(distance: number): number {
  return Number.isFinite(distance) && distance >= 0 && distance < 60
    ? 0.35 * (1 - distance / 60) ** 2
    : 0;
}
