// Picks the workflow runs the merge train may trust as evidence about a PR
// head (github.ts reads the `tested-base` artifact of the `Tests` run).

/** The ids of the runs in a `repos/.../actions/runs` response that can be
 * trusted for a PR: a run of `workflow` in this repository (a fork's
 * same-named branch could forge an artifact), at exactly `p1`, the PR head,
 * and for this PR when the run names its PRs. Newest first as GitHub lists
 * them. */
export function trustedRuns(
  json: string,
  repo: string,
  p1: string,
  pr: number,
  workflow: string,
): number[] {
  let runs: unknown;
  try {
    runs = Reflect.get(Object(JSON.parse(json)), "workflow_runs");
  } catch {
    return [];
  }
  if (!Array.isArray(runs)) return [];
  const ids: number[] = [];
  const list: unknown[] = runs;
  for (const run of list) {
    const get = (o: unknown, k: string): unknown => Reflect.get(Object(o), k);
    const id = get(run, "id");
    const path = get(run, "path");
    const prs = get(run, "pull_requests");
    if (typeof id !== "number" || typeof path !== "string") continue;
    if (path !== workflow && !path.startsWith(`${workflow}@`)) continue;
    if (get(run, "head_sha") !== p1) continue;
    if (get(get(run, "head_repository"), "full_name") !== repo) continue;
    if (
      Array.isArray(prs) &&
      prs.length > 0 &&
      !prs.some((x: unknown) => get(x, "number") === pr)
    )
      continue;
    ids.push(id);
  }
  return ids;
}
