#!/usr/bin/env bash
# Publishes one merged PR's screenshots to the artifacts repo
# (dpologdvinity/daydaze-artifacts) as JPEGs under
# shots/<ISO week>/pr-<n>-<slug>/, with the README galleries rebuilt by
# scripts/shots/merged-shots.ts (#812). Called by merged-shots.yml:
#   bash scripts/shots/merged-shots.sh <pr-number>
# Runs inside GitHub Actions. Env:
#   GH_TOKEN, GH_REPO   the workflow's token (actions and pull-requests read)
#   ARTIFACTS_TOKEN     contents write on the artifacts repo; unset warns and skips
#   SKIP_PUBLISHED      "true": leave a PR that already has a folder alone (the
#                       scheduled sweep); otherwise the PR's folder is replaced
# After a push it comments the gallery link on the PR (needs pull-requests: write).
# Recordings of the branch's `Record` runs and main's earlier shots of the same
# names (before/after) are added when they exist.
# The shots come from the PR's newest `PR screenshots` run that still has its
# `screenshots` artifact, else the release scripts/ci/archive-run.sh made for it.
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

# 1. the PR: it must be merged (merged-shots.ts prepare keeps what the READMEs need)
gh pr view "$pr" --json number,title,url,mergeCommit,mergedAt,headRefOid,headRefName,body > "$work/raw.json"
if [[ $(jq -r '.mergedAt // ""' "$work/raw.json") == "" ]]; then
  echo "::error::PR #$pr is not merged"
  exit 1
fi
sha=$(jq -r .headRefOid "$work/raw.json")
ref=$(jq -r .headRefName "$work/raw.json")
title=$(jq -r .title "$work/raw.json")

# 2. the artifacts repo: a sweep stops here when the PR is already in it
git clone --quiet --depth 1 "https://x-access-token:$ARTIFACTS_TOKEN@github.com/$repo.git" "$work/repo"
if [[ "${SKIP_PUBLISHED:-}" == true ]] && compgen -G "$work/repo/shots/*/pr-$pr-*" > /dev/null; then
  echo "PR #$pr is already published."
  exit 0
fi

# 3. the files of one run: its artifact while it lives, else the release
# scripts/ci/archive-run.sh made for it. fetch_run <run> <artifact and tag kind>
# <file glob> <into>
fetch_run() {
  local run=$1 kind=$2 glob=$3 dest=$4 tag
  rm -rf "$dest" && mkdir -p "$dest"
  if [[ -n $(gh api "repos/$GH_REPO/actions/runs/$run/artifacts" \
    --jq ".artifacts[] | select(.name == \"$kind\" and (.expired | not)) | .id") ]]; then
    gh run download "$run" -n "$kind" -D "$dest"
  else
    tag=$(GH_TOKEN=$ARTIFACTS_TOKEN gh release list --repo "$repo" --limit 1000 \
      --json tagName --jq '.[].tagName' | grep -E "^$kind-.*-$run-[0-9]+$" | sort | tail -1 || true)
    [[ -n "$tag" ]] || return 1
    GH_TOKEN=$ARTIFACTS_TOKEN gh release download "$tag" --repo "$repo" -p "$glob" -D "$dest"
  fi
  [[ -n $(find "$dest" -name "$glob" -print -quit) ]]
}
# the head's own runs first; after a catch-up merge a carried-over approval
# leaves the head without shots, so then the branch's runs
found=
for query in "head_sha=$sha" "branch=$ref"; do
  for run in $(gh api "repos/$GH_REPO/actions/workflows/pr-screenshots.yml/runs?event=pull_request&per_page=20&$query" \
    --jq '.workflow_runs | sort_by(.created_at) | reverse | .[].id'); do
    if fetch_run "$run" screenshots "*.png" "$work/art"; then found=$run; break 2; fi
  done
done
if [[ -z "$found" ]]; then
  echo "PR #$pr has no screenshot run (docs-only, or none was kept): nothing to publish."
  exit 0
fi
echo "Using the screenshots of run $found"

# 4. recordings (MP4) of the PR's branch: `Record` runs started by hand, newest
# first; a clip over 25 MB stays out, a repeated file name gets its run id
mkdir -p "$work/mp4"
for run in $(gh api "repos/$GH_REPO/actions/workflows/record.yml/runs?event=workflow_dispatch&branch=$ref&status=success&per_page=5" \
  --jq '.workflow_runs | sort_by(.created_at) | reverse | .[].id'); do
  fetch_run "$run" recording "*.mp4" "$work/rec" || continue
  while IFS= read -r mp4; do
    name=$(basename "$mp4")
    if [[ $(stat -c %s "$mp4") -gt 26214400 ]]; then
      echo "::warning::$name of run $run is over 25 MB: not copied"
    else
      [[ -e "$work/mp4/$name" ]] && name="$run-$name"
      cp "$mp4" "$work/mp4/$name"
    fi
  done < <(find "$work/rec" -name '*.mp4' | sort)
done

# 5. main's shots of the same names as they stood before the merge: the newest
# `main` screenshot release whose commit is an ancestor of the merge's first
# parent (the gallery branch keeps no history, the releases do)
merge_sha=$(jq -r .mergeCommit.oid "$work/raw.json")
parent=$(gh api "repos/$GH_REPO/commits/$merge_sha" --jq '.parents[0].sha' || true)
base=
if [[ -n "$parent" ]]; then
  for tag in $(GH_TOKEN=$ARTIFACTS_TOKEN gh release list --repo "$repo" --limit 1000 --json tagName \
    --jq '.[].tagName | select(test("^screenshots-main-[0-9a-f]{7}-"))' | head -15); do
    short=${tag#screenshots-main-}
    status=$(gh api "repos/$GH_REPO/compare/${short:0:7}...$parent" --jq .status 2>/dev/null || true)
    if [[ "$status" == ahead || "$status" == identical ]]; then base=$tag; break; fi
  done
fi
[[ -n "$base" ]] && echo "Before shots from release $base" || echo "No earlier main shots found: no before images."

# 6. JPEG at quality 85 keeps the repo small; file names stay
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
if [[ -n "$base" ]]; then
  for jpg in "$work"/jpg/*.jpg; do
    name=$(basename "${jpg%.jpg}")
    rm -rf "$work/old" && mkdir -p "$work/old"
    GH_TOKEN=$ARTIFACTS_TOKEN gh release download "$base" --repo "$repo" -p "$name.png" -D "$work/old" 2> /dev/null || continue
    [[ -f "$work/old/$name.png" ]] && "$im" "$work/old/$name.png" -quality 85 "$work/jpg/$name-before.jpg"
  done
fi

# 7. commit it all; a rejected push starts over from the new head, because
# the generated READMEs would only conflict in a rebase
cd "$work/repo"
git config user.name daydaze-bot
git config user.email actions@users.noreply.github.com
# one comment on the PR with the gallery link, updated in place on a rerun
comment() {
  local marker='<!-- merged-shots -->' id
  printf '%s\nScreenshots, description and recordings of this PR: https://github.com/%s/blob/master/%s/README.md\n' \
    "$marker" "$repo" "$1" > "$work/comment.md"
  id=$(gh api "repos/$GH_REPO/issues/$pr/comments" --paginate \
    --jq ".[] | select(.body | contains(\"$marker\")) | .id" | head -1)
  if [[ -n "$id" ]]; then
    gh api -X PATCH "repos/$GH_REPO/issues/comments/$id" -F body=@"$work/comment.md" > /dev/null
  else
    gh pr comment "$pr" --body-file "$work/comment.md" > /dev/null
  fi
}
for attempt in 1 2 3; do
  dir=$(node --experimental-strip-types "$here/merged-shots.ts" prepare "$work/raw.json" .)
  cp "$work"/jpg/*.jpg "$dir/"
  cp "$work"/mp4/* "$dir/" 2> /dev/null || true
  node --experimental-strip-types "$here/merged-shots.ts" index .
  git add -A
  if git diff --cached --quiet; then
    echo "PR #$pr is already published unchanged."
    comment "$dir" || echo "::warning::could not comment on PR #$pr"
    exit 0
  fi
  git commit --quiet -m "shots: PR #$pr $title"
  if git push --quiet origin HEAD:master; then
    echo "Published: https://github.com/$repo/tree/master/$dir" | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
    comment "$dir" || echo "::warning::could not comment on PR #$pr"
    exit 0
  fi
  echo "Push rejected (attempt $attempt): refetching."
  git fetch --quiet origin master
  git reset --quiet --hard origin/master
done
echo "::error::Could not push PR #$pr's screenshots after 3 attempts"
exit 1
