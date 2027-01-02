#!/usr/bin/env bash
# check-group.sh <main-sha> [<head-sha>...]: checks the combination the merge
# train would land. In a temporary worktree at <main-sha> it merges each head
# in order (none: main alone), then runs the blocking commands of the required
# `ci` jobs (lint, test, build in .github/workflows/ci.yml, skipping steps
# marked `continue-on-error: true`; a unit test keeps the two lists equal):
# `npm ci`, the lint steps, `npm run test:coverage` (with its
# coverage thresholds), `npm run build` and `npm run perf:budget`. Exits 0 only
# when every step passes. It runs on a clean CI checkout (so `npm ci` belongs
# here) and removes the worktree on exit.
#
# Exit status: 0 green; 1 red (a head does not merge cleanly, or a check exits
# 1 to 125: tsc exits 2 on type errors, the dependency check with its violation count); 2
# bad arguments; 3 infrastructure: the check could not be set up (a head could
# not be fetched, no temporary directory or worktree, `npm ci` failed) or a
# check died without a verdict (126 not executable, 127 not found, 128 and
# above killed by a signal), or the registry or PyPI could not be reached by
# the two network checks (`npm audit`, `pipx run ruff`), which exit 1 in that
# case too. Only 0 and 1 are a verdict on the pull requests; tick.ts treats
# anything else as an error.
set -euo pipefail
[ "$#" -ge 1 ] || { echo "usage: check-group.sh <main-sha> [<head-sha>...]" >&2; exit 2; }
main=$1
shift

dir=$(mktemp -d "${TMPDIR:-/tmp}/merge-train-group.XXXXXX") || exit 3
repo=$(git rev-parse --show-toplevel) || exit 3
# the trap must run git from the repository, whatever directory a step left us in
cleanup() {
  git -C "$repo" worktree remove --force "$dir" 2> /dev/null || true
  rm -rf "$dir"
}
trap cleanup EXIT

# step <command...>: runs a check; an exit status of 1 to 125 is the verdict
# "red" (tools differ: eslint 1, tsc 2, the dependency check the violation count), while
# 126, 127 and 128 or more (not executable, not found, a signal) are not a
# verdict, so they are infrastructure (3). With NET_STEP set (see netstep) a
# failing check whose output shows it could not reach the network is
# infrastructure too, not red.
step() {
  echo "check-group: $*"
  local code=0 log=""
  if [ -n "${NET_STEP:-}" ]; then
    # outside the worktree, so a later format check never sees the log
    log=$(mktemp "${TMPDIR:-/tmp}/check-group-step.XXXXXX") || exit 3
    # a file, not a pipe into tee: the status is the check's own, and a failing
    # tee or cat cannot turn into a verdict on the pull requests
    "$@" > "$log" 2>&1 || code=$?
    cat "$log" || true
  else
    "$@" || code=$?
  fi
  case $code in
    0) ;;
    126 | 127 | 12[89] | 1[3-9][0-9] | [2-9][0-9][0-9]) echo "check-group: '$*' exited $code without a verdict" >&2; exit 3 ;;
    *)
      if [ -n "$log" ] && grep -iE "$NET_LINES" "$log" | grep -qiE "$NET_ERRORS"; then
        echo "check-group: '$*' could not reach the network, not a verdict" >&2
        rm -f "$log"
        exit 3
      fi
      exit 1
      ;;
  esac
  [ -z "$log" ] || rm -f "$log"
}

# What npm and pip print when the registry or PyPI is unreachable (npm audit
# and pip both exit 1 then): a lookup, connect or timeout failure, or the
# registry answering the audit request with an error. Only the installers' own
# message lines (NET_LINES) are searched, so a lint diagnostic that happens to
# contain one of these words in a file name or message stays a red verdict.
NET_LINES='^(npm (error|ERR!)|ERROR:|WARNING:|Fatal error)'
NET_ERRORS='audit endpoint returned an error|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNREFUSED|ECONNRESET|Temporary failure in name resolution|Failed to establish a new connection|Max retries exceeded|Could not find a version that satisfies|No matching distribution'

# netstep <command...>: step for the checks that need the network
netstep() { NET_STEP=1 step "$@"; }

# the PR heads are not local objects on a fresh CI checkout
for sha in "$main" "$@"; do
  git cat-file -e "$sha^{commit}" 2> /dev/null || git fetch --no-tags --quiet origin "$sha" || exit 3
done

echo "check-group: worktree at main ${main:0:7}"
git worktree add --detach "$dir" "$main" || exit 3
cd "$dir" || exit 3
for head in "$@"; do
  echo "check-group: merging ${head:0:7}"
  code=0
  git -c user.name=merge-train -c user.email=merge-train@users.noreply.github.com \
    merge --no-ff --no-edit "$head" || code=$?
  case $code in
    0) ;;
    1) echo "check-group: ${head:0:7} does not merge cleanly" >&2; exit 1 ;;
    *) echo "check-group: merging ${head:0:7} failed ($code)" >&2; exit 3 ;;
  esac
done
echo "check-group: npm ci"
npm ci || exit 3
# the lint job
step npm run lint
netstep pipx run ruff==0.17.2 check .
step npm run lint:md
step npm run lint:dead
step npm run lint:headers
step npm run lint:deps
# lint:spelling is advisory in ci.yml (continue-on-error: true) and excluded from verify
step npm run format:check
step npm run typecheck
# the test job
step npm run test:coverage
# the build job
step npm ls --omit=optional > /dev/null
netstep npm audit --omit=dev --audit-level=high
step npm run build
step npm run perf:budget
echo "check-group: all steps passed"
