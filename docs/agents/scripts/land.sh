#!/bin/bash
# land.sh <branch> <worktree-name> <message>: land one branch from push to cleanup.
#
# Steps: push the branch, open its PR (reusing an open one; created as a draft,
# then marked ready), wait up to 30 min for CodeRabbit and Sourcery to review the
# head with every review thread resolved, then turn on GitHub's auto-merge bound
# to that head. main merges a PR once it has no conflicts with main and every
# required check passes (browser suites included); it need not be up to date, so
# green PRs merge in parallel. The script then polls every 3 min (up to 4 hours)
# for the merge, reporting failed checks, pending screenshot review and
# unresolved review threads, and finally removes the worktree and the local and
# remote branch. No local verify: the owner's machine stays free.
#
# Env: DAYDAZE_MAIN (main checkout, default ~/git/daydaze), GH_REPO (owner/name;
# default derived from the origin remote).
# Output: one status line per event, prefixed with the worktree name (QUEUED,
# MERGED, CONFLICT, CHECK-FAIL, NO-REVIEW, TIMEOUT, ...). Exit 0 only after the
# merge; 1 on any stop condition. Holds a flock shared with prune-worktrees.sh so
# the worktree is not pruned mid-landing.
set -o pipefail
b=$1; w=$2; msg=$3
# Canonical path (pwd -P), like prune-worktrees.sh: both hash the worktree path for the
# shared lock below, and git worktree list reports resolved paths, not symlinks.
M=$(cd "${DAYDAZE_MAIN:-$HOME/git/daydaze}" && pwd -P) || exit 1; d=$M/.worktrees/$w
# Coordinate with prune-worktrees.sh; keep the checkout reserved until landing ends.
cleanup_dir=$(git -C "$M" rev-parse --path-format=absolute --git-common-dir)
# realpath -m resolves a symlinked .worktrees or worktree name too (no part needs to exist yet)
cleanup_key=$(printf '%s' "$(realpath -m "$d")" | sha256sum | cut -c1-16)
exec 9>"$cleanup_dir/daydaze-cleanup-$cleanup_key.lock"
flock -n 9 || { echo "Another landing or cleanup is active; retry later."; exit 1; }
# gh finds the repo from the cwd, which another landing of the same PR can delete
export GH_REPO=${GH_REPO:-$(git -C "$M" remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')}
[ -d "$d" ] || git -C "$M" worktree add -q "$d" "$b"
# Dependencies and ESLint's cache are shared with the main checkout. Keep cache
# creation lazy so a fresh checkout still works when lint has not run there yet.
[ -e "$d/node_modules" ] || ln -s "$M/node_modules" "$d/node_modules"
[ -e "$M/.cache" ] && { [ -e "$d/.cache" ] || ln -s "$M/.cache" "$d/.cache"; }
cd "$d" || exit 1
[ -z "$(git status --porcelain)" ] || { echo "$w DIRTY: $(git status --porcelain | head -3 | tr '\n' ' ')"; exit 1; }
# bots add commits to PR branches: take them first
git pull -q --no-rebase --no-edit origin "$b" 2>/dev/null
# No catch-up merge: each one restarts CI and resets screenshot-review. Only stop on a real conflict.
git fetch origin main || exit 1
git merge-tree --write-tree HEAD origin/main >/dev/null || { echo "$w CONFLICT with main: merge origin/main into $b, fix, rerun"; exit 1; }
git push -q origin "HEAD:refs/heads/$b" || exit 1
pr=$(gh pr list --head "$b" --state open --json number -q '.[0].number')
[ -n "$pr" ] || pr=$(gh pr create --draft --base main --head "$b" --assignee dpologdvinity --title "$(git log -1 --format=%s)" --body "$msg

Landed with "'`docs/agents/scripts/land.sh`.' | grep -o '[0-9]*$')
[ -n "$pr" ] || { echo "$w NO-PR for $b"; exit 1; }
"$M/docs/agents/scripts/rename-session.sh" "PR #$pr" 2>/dev/null || true
rename-session "PR #$pr" 2>/dev/null || true
gh pr ready "$pr" > /dev/null 2>&1
# Like automerge.yml (#554): CodeRabbit and Sourcery aren't required checks,
# so wait up to 30 min for their review of the head before enabling auto-merge, bound to that head.
reviews_ready() {
  [[ $1 == completed:success || $1 == completed:neutral || $1 == completed:skipped ]] &&
    [[ $2 == completed:success || $2 == completed:skipped ]]
}
enabled=
for _ in $(seq 1 30); do
  sha=$(gh pr view "$pr" --json headRefOid -q .headRefOid)
  coderabbit=$(gh api "repos/$GH_REPO/commits/$sha/check-runs?check_name=CodeRabbit" -q '(.check_runs[0] // {}) | (.status // "missing") + ":" + (.conclusion // "missing")' 2>/dev/null || echo missing)
  sourcery=$(gh api "repos/$GH_REPO/commits/$sha/check-runs?check_name=Sourcery%20review" -q '(.check_runs[0] // {}) | (.status // "missing") + ":" + (.conclusion // "missing")' 2>/dev/null || echo missing)
  # Like automerge.yml: wait for every review thread to be resolved (>100 counts as open).
  open_threads=$(gh api graphql -F owner="${GH_REPO%/*}" -F name="${GH_REPO#*/}" -F num="$pr" -f query='query($owner:String!,$name:String!,$num:Int!){repository(owner:$owner,name:$name){pullRequest(number:$num){reviewThreads(first:100){totalCount nodes{isResolved}}}}}' -q '.data.repository.pullRequest.reviewThreads | if .totalCount > 100 then 1 else [.nodes[] | select(.isResolved|not)] | length end' 2>/dev/null || echo 1)
  reviews_ready "$coderabbit" "$sourcery" && [[ $open_threads == 0 ]] && gh pr merge "$pr" --auto --merge --match-head-commit "$sha" > /dev/null 2>&1 && { enabled=1; break; }
  sleep 60
done
[ -n "$enabled" ] || { echo "$w NO-REVIEW: CodeRabbit: $coderabbit, Sourcery: $sourcery; auto-merge remains disabled"; exit 1; }
echo "$w QUEUED PR #$pr (auto-merge on)"
echo "For mapped visual changes, inspect and approve the current run's screenshots: gh pr checks $pr."
review_link=
last_threads=
# a full browser run is ~35 min: check every 3 min (agents share one API limit) for up to 4 hours
for _ in $(seq 1 80); do
  state=$(gh pr view "$pr" --json state,mergeStateStatus,autoMergeRequest -q '"\(.state) \(.mergeStateStatus) \(.autoMergeRequest != null)"')
  case $state in
    MERGED*) break ;;
    CLOSED*) echo "$w CLOSED PR #$pr"; exit 1 ;;
    *DIRTY*) echo "$w CONFLICT with main on PR #$pr: merge main into $b, push, rerun"; exit 1 ;;
    *false) echo "$w AUTO-MERGE-OFF on PR #$pr (someone turned it off)"; exit 1 ;;
  esac
  checks=$(gh pr checks "$pr" --json name,bucket,state,link 2>/dev/null)
  if [ -n "$checks" ]; then
    failed=$(jq -r '[.[] | select(.bucket == "fail" or
      (.name == "screenshot-review" and .bucket == "cancel")) | .name] | join(", ")' <<< "$checks")
    if [ -n "$failed" ]; then
      echo "$w CHECK-FAIL on PR #$pr: $failed"
      if [[ $failed == *screenshot-review* ]]; then
        echo "Push a new head to restart screenshot review."
      fi
      exit 1
    fi
    pending_review=$(jq -r '.[] | select(.state == "WAITING" and .name == "review screenshots") | .link' <<< "$checks")
    if [ -n "$pending_review" ] && [ "$pending_review" != "$review_link" ]; then
      echo "$w SCREENSHOT REVIEW on PR #$pr: $pending_review"
      review_link=$pending_review
    fi
  fi
  if threads=$(gh api graphql --paginate -F owner="${GH_REPO%%/*}" -F name="${GH_REPO#*/}" -F pr="$pr" \
    -f query='query($owner:String!,$name:String!,$pr:Int!,$endCursor:String){repository(owner:$owner,name:$name){pullRequest(number:$pr){reviewThreads(first:100,after:$endCursor){pageInfo{hasNextPage endCursor}nodes{id isResolved}}}}}' \
    | jq -cs '[.[].data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved == false) | .id] | sort'); then
    if [ "$threads" != "$last_threads" ] && [ "$threads" != '[]' ]; then
      echo "$w REVIEW THREADS on PR #$pr: $threads unresolved (fix or reply and resolve)"
    fi
    last_threads=$threads
  else
    echo "$w REVIEW LOOKUP FAILED on PR #$pr; thread status is unknown" >&2
  fi
  sleep 180
done
if [ "$(gh pr view "$pr" --json state -q .state)" = MERGED ]; then
  echo "$w MERGED PR #$pr"
  cd "$M" && git worktree remove --force "$d" && git branch -D "$b" > /dev/null
  git push -q origin --delete "$b" 2>&1 | grep -v "^remote:"
else echo "$w TIMEOUT: PR #$pr not merged after 4 hours"; exit 1; fi
