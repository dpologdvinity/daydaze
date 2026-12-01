#!/usr/bin/env bash
# catch-up-pick.sh <head-sha> <map-dir>: for a PR head that only merges main
# into an already browser-tested commit (main-merged-only.sh), prints "all",
# "none" or a Playwright grep: the browser tests both the PR's own changes
# (/tmp/changed.txt, from pr-files.sh) and the main commits just merged in
# reach. The selection logic is scripts/catch-up-tests.ts; this only gathers
# its inputs. Needs GH_TOKEN, GH_REPO and PR.
#
# The merged-in commits are p2 minus the main the PR was last tested against:
# the base recorded by that run's `tested-base` artifact (playwright.yml), else
# the merge base of the head's two parents.
set -euo pipefail
head=${1:?head sha}
map=${2:?test map dir}
read -r p1 p2 < <(gh api "repos/$GH_REPO/commits/$head" -q '[.parents[].sha] | join(" ")')

base=""
for id in $(gh run list -R "$GH_REPO" --workflow Tests --commit "$p1" --status success --json databaseId -q '.[].databaseId'); do
  rm -rf /tmp/tested-base
  if gh run download "$id" -R "$GH_REPO" -n tested-base -D /tmp/tested-base 2>/dev/null; then
    base=$(jq -r '.base // empty' /tmp/tested-base/tested-base.json)
    [[ "$base" =~ ^[0-9a-f]{40}$ ]] && break
    base=""
  fi
done
[ -n "$base" ] || base=$(gh api "repos/$GH_REPO/compare/$p2...$p1" -q .merge_base_commit.sha)

gh api --paginate "repos/$GH_REPO/compare/$base...$p2" -q '.files[].filename' > /tmp/delta.txt
# the compare API lists at most 300 files: a longer delta can't be vouched for
if [ "$(wc -l < /tmp/delta.txt)" -ge 300 ]; then echo all; exit 0; fi
bash scripts/pr-files.sh --added "$PR" > /tmp/added.txt
node --experimental-strip-types scripts/catch-up-tests.ts "$map" /tmp/changed.txt /tmp/delta.txt /tmp/added.txt
