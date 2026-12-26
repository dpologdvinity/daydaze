// Reads the opt-in "Shots:" line from a pull request description, so PR
// screenshots run only when the author asks for them (pr-screenshots.yml):
//
//   Shots: none              no capture (the default when there is no line)
//   Shots: auto              the file-based pick (scripts/pr-shots.ts)
//   Shots: city-day room=city&at=10,5&turn=4   exactly these shots
//
// The description is untrusted text, so only tokens made of safe characters
// are passed on; the rest are reported as rejected. The CLI reads the body
// from PR_BODY and prints `auto`, nothing, or the space-separated shots.

/** Most shots one PR may request: each costs minutes on the CPU renderer. */
export const MAX_REQUESTED_SHOTS = 8;

/** A registry name or raw query: starts alphanumeric, URL-ish characters only. */
const SAFE_TOKEN = /^[A-Za-z0-9][A-Za-z0-9=&,._:/-]{0,119}$/;

export type ShotRequest =
  | { mode: "none"; rejected: string[] }
  | { mode: "auto"; rejected: string[] }
  | { mode: "list"; shots: string[]; rejected: string[] };

/** Hidden spans: a Shots line in a code fence or HTML comment is only an example. */
const HIDDEN: readonly (readonly [string, string])[] = [
  ["```", "```"],
  ["<!--", "-->"],
];

/**
 * The text outside fenced code and HTML comments. Scans for the markers
 * instead of a regex, so an unclosed fence or comment hides everything after
 * it rather than leaving its opener behind.
 */
function visibleText(body: string): string {
  let out = "";
  let i = 0;
  for (;;) {
    let next = -1;
    let close = "";
    for (const [open, end] of HIDDEN) {
      const at = body.indexOf(open, i);
      if (at !== -1 && (next === -1 || at < next)) {
        next = at;
        close = end;
      }
    }
    if (next === -1) return out + body.slice(i);
    out += body.slice(i, next);
    const opener = body.startsWith("```", next) ? 3 : 4;
    const end = body.indexOf(close, next + opener);
    if (end === -1) return out;
    i = end + close.length;
  }
}

export function parseShotRequest(body: string): ShotRequest {
  const line = /^[ \t]*shots:[ \t]*(.*)$/im.exec(visibleText(body));
  const value = line?.[1]?.trim() ?? "";
  const lower = value.toLowerCase();
  if (lower === "" || lower === "none") return { mode: "none", rejected: [] };
  if (lower === "auto") return { mode: "auto", rejected: [] };
  const shots: string[] = [];
  const rejected: string[] = [];
  for (const token of value.split(/\s+/)) {
    const safe = SAFE_TOKEN.test(token) && !token.includes("..");
    if (!safe || shots.length >= MAX_REQUESTED_SHOTS) {
      if (!shots.includes(token)) rejected.push(token);
    } else if (!shots.includes(token)) shots.push(token);
  }
  return shots.length > 0
    ? { mode: "list", shots, rejected }
    : { mode: "none", rejected };
}

if (import.meta.main) {
  const request = parseShotRequest(process.env.PR_BODY ?? "");
  if (request.rejected.length > 0)
    console.error(
      `Ignored unsafe or extra shots: ${request.rejected.join(" ")}`,
    );
  console.log(
    request.mode === "auto"
      ? "auto"
      : request.mode === "list"
        ? request.shots.join(" ")
        : "",
  );
}
