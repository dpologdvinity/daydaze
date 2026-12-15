#!/usr/bin/env bash
# Publishes one merged PR's screenshots to the artifacts repo
# (dpologdvinity/daydaze-artifacts) as JPEGs under
# shots/<ISO week>/pr-<n>-<slug>/, with the README galleries rebuilt by
# scripts/merged-shots.ts (#812). Called by merged-shots.yml:
#   bash scripts/merged-shots.sh <pr-number>
# Runs inside GitHub Actions. Env:
#   GH_TOKEN, GH_REPO   the workflow's token (actions and pull-requests read)
#   ARTIFACTS_TOKEN     contents write on the artifacts repo; unset warns and skips
#   SKIP_PUBLISHED      "true": leave a PR that already has a folder alone (the
#                       scheduled sweep); otherwise the PR's folder is replaced
# The shots come from the PR's newest `PR screenshots` run that still has its
# `screenshots` artifact, else the release scripts/archive-run.sh made for it.
# A PR without any is logged and skipped (exit 0).
set -euo pipefail
pr=$1
here=$(cd "$(dirname "$0")" && pwd)
repo=${ARTIFACTS_REPO:-dpologdvinity/daydaze-artifacts}
if [[ -z "${ARTIFACTS_TOKEN:-}" ]]; then
  echo "::warning::ARTIFACTS_TOKEN is not set, so PR #$pr's screenshots are not published"
  exit 0
fi
work=$(mktemp -d)
mkdir -p "$work/art" "$work/jpg"

# 1. the PR: it must be merged; keep what the indexes need in pr.json
gh pr view "$pr" --json number,title,url,mergeCommit,mergedAt,headRefOid,headRefName > "$work/raw.json"
if [[ $(jq -r '.mergedAt // ""' "$work/raw.json") == "" ]]; then
  echo "::error::PR #$pr is not merged"
  exit 1
fi
jq -c '{number, title, url, mergeSha: .mergeCommit.oid, mergedAt}' "$work/raw.json" > "$work/pr.json"
sha=$(jq -r .headRefOid "$work/raw.json")
ref=$(jq -r .headRefName "$work/raw.json")
title=$(jq -r .title "$work/raw.json")

# 2. the artifacts repo: a sweep stops here when the PR is already in it
git clone --quiet --depth 1 "https://x-access-token:$ARTIFACTS_TOKEN@github.com/$repo.git" "$work/repo"
if [[ "${SKIP_PUBLISHED:-}" == true ]] && compgen -G "$work/repo/shots/*/pr-$pr-*" > /dev/null; then
  echo "PR #$pr is already published."
  exit 0
fi

# 3. the images of one `PR screenshots` run: its artifact while it lives, else
# the release scripts/archive-run.sh made for it
fetch_run() {
  local run=$1 tag
  rm -rf "$work/art" && mkdir -p "$work/art"
  if [[ -n $(gh api "repos/$GH_REPO/actions/runs/$run/artifacts" \
    --jq '.artifacts[] | select(.name == "screenshots" and (.expired | not)) | .id') ]]; then
    gh run download "$run" -n screenshots -D "$work/art"
  else
    tag=$(GH_TOKEN=$ARTIFACTS_TOKEN gh release list --repo "$repo" --limit 1000 \
      --json tagName --jq '.[].tagName' | grep -E "^screenshots-.*-$run-[0-9]+$" | sort | tail -1 || true)
    [[ -n "$tag" ]] || return 1
    GH_TOKEN=$ARTIFACTS_TOKEN gh release download "$tag" --repo "$repo" -p '*.png' -D "$work/art"
  fi
  [[ -n $(find "$work/art" -name '*.png' -print -quit) ]]
}
# the head's own runs first; after a catch-up merge a carried-over approval
# leaves the head without shots, so then the branch's runs
found=
for query in "head_sha=$sha" "branch=$ref"; do
  for run in $(gh api "repos/$GH_REPO/actions/workflows/pr-screenshots.yml/runs?event=pull_request&per_page=20&$query" \
    --jq '.workflow_runs | sort_by(.created_at) | reverse | .[].id'); do
    if fetch_run "$run"; then found=$run; break 2; fi
  done
done
if [[ -z "$found" ]]; then
  echo "PR #$pr has no screenshot run (docs-only, or none was kept): nothing to publish."
  exit 0
fi
echo "Using the screenshots of run $found"

# 4. JPEG at quality 85 keeps the repo small; file names stay
im=$(command -v magick || command -v convert || true)
if [[ -z "$im" ]]; then
  # the runner image has no ImageMagick on some versions
  sudo apt-get update -qq
  sudo apt-get install -y -qq --no-install-recommends imagemagick
  im=$(command -v magick || command -v convert)
fi
while IFS= read -r png; do
  "$im" "$png" -quality 85 "$work/jpg/$(basename "${png%.png}").jpg"
done < <(find "$work/art" -name '*.png' | sort)

# 5. commit it all; a rejected push starts over from the new head, because
# the generated READMEs would only conflict in a rebase
cd "$work/repo"
git config user.name daydaze-bot
git config user.email actions@users.noreply.github.com
for attempt in 1 2 3; do
  rm -rf shots/*/pr-"$pr"-*
  dir=$(node --experimental-strip-types "$here/merged-shots.ts" path "$work/pr.json")
  mkdir -p "$dir"
  cp "$work"/jpg/*.jpg "$dir/"
  cp "$work/pr.json" "$dir/pr.json"
  node --experimental-strip-types "$here/merged-shots.ts" index .
  git add -A
  if git diff --cached --quiet; then
    echo "PR #$pr is already published unchanged."
    exit 0
  fi
  git commit --quiet -m "shots: PR #$pr $title"
  if git push --quiet origin HEAD:master; then
    echo "Published: https://github.com/$repo/tree/master/$dir" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
    exit 0
  fi
  echo "Push rejected (attempt $attempt): refetching."
  git fetch --quiet origin master
  git reset --quiet --hard origin/master
done
echo "::error::Could not push PR #$pr's screenshots after 3 attempts"
exit 1
