#!/usr/bin/env bash
# check-group.sh <main-sha> <head-sha>...: checks the combination the merge
# train would land. In a temporary worktree at <main-sha> it merges each head
# in order, then runs what the required `ci` jobs run: `npm ci`,
# `npm run verify` and ruff. Exits 0 only when every step passes. It runs on a
# clean CI checkout (so `npm ci` belongs here) and removes the worktree on exit.
#
# Exit status: 0 green; 1 red (a head does not merge cleanly, or verify or ruff
# fails); 2 bad arguments; 3 the check could not be set up (a head could not be
# fetched, the worktree could not be made, `npm ci` failed). Only 0 and 1 are
# a verdict on the pull requests; tick.ts treats anything else as an error.
set -euo pipefail
[ "$#" -ge 2 ] || { echo "usage: check-group.sh <main-sha> <head-sha>..." >&2; exit 2; }
main=$1
shift

dir=$(mktemp -d "${TMPDIR:-/tmp}/merge-train-group.XXXXXX")
repo=$(git rev-parse --show-toplevel)
# the trap must run git from the repository, whatever directory a step left us in
cleanup() {
  git -C "$repo" worktree remove --force "$dir" 2> /dev/null || true
  rm -rf "$dir"
}
trap cleanup EXIT

# the PR heads are not local objects on a fresh CI checkout
for sha in "$main" "$@"; do
  git cat-file -e "$sha^{commit}" 2> /dev/null || git fetch --no-tags --quiet origin "$sha" || exit 3
done

echo "check-group: worktree at main ${main:0:7}"
git worktree add --detach "$dir" "$main" || exit 3
cd "$dir"
for head in "$@"; do
  echo "check-group: merging ${head:0:7}"
  git -c user.name=merge-train -c user.email=merge-train@users.noreply.github.com \
    merge --no-ff --no-edit "$head" || { echo "check-group: ${head:0:7} does not merge cleanly" >&2; exit 1; }
done
echo "check-group: npm ci"
npm ci || exit 3
echo "check-group: npm run verify"
npm run verify || exit 1
echo "check-group: ruff"
pipx run ruff==0.17.2 check . || exit 1
echo "check-group: all steps passed"
