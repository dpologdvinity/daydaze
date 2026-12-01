#!/usr/bin/env bash
# check-group.sh <main-sha> <head-sha>...: checks the combination the merge
# train would land. In a temporary worktree at <main-sha> it merges each head
# in order, then runs what the required `ci` jobs run: `npm ci`,
# `npm run verify` and ruff. Exits 0 only when every step passes. It runs on a
# clean CI checkout (so `npm ci` belongs here) and removes the worktree on exit.
set -euo pipefail
main=${1:?main sha}
shift
[ "$#" -gt 0 ] || { echo "check-group: no head shas" >&2; exit 2; }

dir=$(mktemp -d "${TMPDIR:-/tmp}/merge-train-group.XXXXXX")
repo=$(git rev-parse --show-toplevel)
# the trap must run git from the repository, whatever directory a step left us in
cleanup() {
  git -C "$repo" worktree remove --force "$dir" 2> /dev/null || true
  rm -rf "$dir"
}
trap cleanup EXIT

echo "check-group: worktree at main ${main:0:7}"
git worktree add --detach "$dir" "$main"
cd "$dir"
for head in "$@"; do
  echo "check-group: merging ${head:0:7}"
  git -c user.name=merge-train -c user.email=merge-train@users.noreply.github.com \
    merge --no-ff --no-edit "$head"
done
echo "check-group: npm ci"
npm ci
echo "check-group: npm run verify"
npm run verify
echo "check-group: ruff"
pipx run ruff==0.17.2 check .
echo "check-group: all steps passed"
