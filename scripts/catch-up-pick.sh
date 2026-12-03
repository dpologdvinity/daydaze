#!/usr/bin/env bash
# catch-up-pick.sh <head-sha> <map-dir> <test-merge-sha>: for a PR head that
# only merges main into an already browser-tested commit (main-merged-only.sh),
# prints "all", "none" or a Playwright grep: the browser tests both the PR's own
# changes (changed.txt, from pr-files.sh) and the main commits just merged in
# reach. Edits made during the merge instead use the PR's normal selection.
# Scratch files live in $CATCH_UP_TMP (default /tmp). All decisions (which base, the 300-file cap, the selection) are in
# scripts/catch-up-tests.ts; this only gathers its inputs. Needs GH_TOKEN, GH_REPO and PR.
#
# The merged-in commits are the main this run tests against (the test-merge
# commit's first parent, which holds p2 and may be newer) minus the main the PR
# was last tested against: the base recorded by that run's `tested-base`
# artifact (playwright.yml), else the merge base of the head's two parents.
set -euo pipefail
head=${1:?head sha}
map=${2:?test map dir}
test_merge=${3:?test-merge sha}
tmp=${CATCH_UP_TMP:-/tmp}

# A combined diff lists paths whose result differs from both parents.
# The plan checkout includes the head and both parents. Missing history
# makes it unsafe to narrow the test selection.
if ! merge_edits=$(git rev-parse "$head^1" "$head^2" > /dev/null &&
  git diff-tree -c -r --no-renames --name-only --no-commit-id "$head"); then
  echo "catch-up-pick: merge history unavailable; running the full suite" >&2
  echo all
  exit 0
fi
if [ -n "$merge_edits" ]; then
  echo "catch-up-pick: merge edits found; using normal selection" >&2
  { cat "$tmp/changed.txt"; printf '\n%s\n' "$merge_edits"; } |
    BASE_REV= node --experimental-strip-types scripts/select-tests.ts "$map"
  exit
fi

read -r p1 p2 < <(gh api "repos/$GH_REPO/commits/$head" -q '[.parents[].sha] | join(" ")')

# newest first, numbered so the glob below keeps that order; the TS picks the
# first usable artifact (a run without one, or a malformed one, is skipped)
rm -rf "$tmp/tested-base"
n=0
for id in $(gh run list -R "$GH_REPO" --workflow Tests --commit "$p1" --status success -L 5 --json databaseId -q '.[].databaseId'); do
  n=$((n + 1))
  gh run download "$id" -R "$GH_REPO" -n tested-base -D "$(printf '%s/tested-base/%02d' "$tmp" "$n")" > /dev/null 2>&1 || true
done
merge_base=$(gh api "repos/$GH_REPO/compare/$p2...$p1" -q .merge_base_commit.sha)
base=$(node --experimental-strip-types scripts/catch-up-tests.ts base "$merge_base" "$tmp"/tested-base/*/tested-base.json)

tested_main=$(gh api "repos/$GH_REPO/commits/$test_merge" -q '.parents[0].sha')
# a rename lists the old path too: the tests that loaded it are affected;
# only a compare's first page has files, later pages have null
gh api --paginate "repos/$GH_REPO/compare/$base...$tested_main" -q '(.files // [])[] | .filename, (.previous_filename // empty)' > "$tmp/delta.txt"
bash scripts/pr-files.sh --added "$PR" > "$tmp/added.txt"
node --experimental-strip-types scripts/catch-up-tests.ts "$map" "$tmp/changed.txt" "$tmp/delta.txt" "$tmp/added.txt"
