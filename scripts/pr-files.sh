#!/usr/bin/env bash
# Lists a pull request's changed files, one per line, for the CI checks that
# pick what to run (docs-only.ts, select-tests.ts, pr-shots.ts).
#
#   GH_REPO=owner/repo bash scripts/pr-files.sh [--added] <pr-number>
#
# --added lists only the files the PR adds (status "added"); catch-up-tests.ts
# treats those as unmapped-by-design instead of a reason to run everything.
# gh pr diff refuses PRs over 300 files, so this pages the pulls API. Any
# failed page fails the script (pipefail), never a silently shorter list.
# The API also stops at 3,000 files without saying so: at that count a last
# "*" line follows, a path no check can vouch for, so docs-only.ts answers
# false and select-tests.ts runs the full suite.
set -euo pipefail
filter='.[] | .filename, (.previous_filename // empty)'
if [ "${1:-}" = "--added" ]; then
  filter='.[] | select(.status == "added") | .filename'
  shift
fi
files=$(gh api --paginate "repos/${GH_REPO:?set GH_REPO to owner/repo}/pulls/${1:?pull request number}/files" --jq "$filter")
printf '%s\n' "$files"
# the 3,000 cap marker is the full list's; --added stays a plain list
if [ "$filter" = '.[] | .filename, (.previous_filename // empty)' ] && [ "$(printf '%s\n' "$files" | wc -l)" -ge 3000 ]; then
  echo "*"
fi
