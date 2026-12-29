// Snapshots: what a saved photo is called and what's written under it. Pure
// text helpers; the client captures the canvas and uses these for the saved
// file name and the border caption. Dates read in the device's local time.

// Three-letter English month names, indexed by Date#getMonth (0 = January).
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

// Two-digit zero padding.
const pad = (n: number) => String(n).padStart(2, "0");

/** A file name like `daydaze-the-coconut-grove-2026-10-18-1930.png`: the place
 * as a lowercase slug ("photo" if nothing is left), then the local date and
 * time (HHMM). */
export function photoFileName(place: string, at: Date): string {
  const slug = place
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  const time = `${pad(at.getHours())}${pad(at.getMinutes())}`;
  return `daydaze-${slug || "photo"}-${day}-${time}.png`;
}

/** The caption on the photo's border: the place and the date, like
 * `The Coconut Grove · Oct 18, 2026`. */
export function photoCaption(place: string, at: Date): string {
  return `${place} · ${MONTHS[at.getMonth()]} ${at.getDate()}, ${at.getFullYear()}`;
}
