#!/bin/bash
# prune-worktrees.sh [--apply]: remove finished agent worktrees under
# $DAYDAZE_MAIN/.worktrees (default: the main checkout this script lives in).
# A worktree is pruned only when it is clean (the sole ignored entries allowed are
# the shared node_modules and .cache symlinks), unlocked, not on main, has no open
# PR, and its tip is on origin/main or exactly the head of a closed PR. Worktrees
# held by a running land.sh (same flock file) are skipped. Dry-run by default:
# prints WOULD PRUNE / KEEP lines; --apply removes the worktree and deletes the
# local branch only if it still points at the checked tip. Needs git, gh, jq,
# flock. Env: DAYDAZE_MAIN, GH_REPO (owner/name, default from origin).
# Exit: 0 on success, 1 if any lookup or removal failed, 2 on bad usage.
set -euo pipefail
apply=0
case "${1:-}" in
  --apply) apply=1 ;;
  -h|--help) echo 'Usage: prune-worktrees.sh [--apply] (dry-run by default)'; exit 0 ;;
  '') ;;
  *) echo 'Usage: prune-worktrees.sh [--apply]' >&2; exit 2 ;;
esac
(($# <= 1)) || exit 2
for cmd in git gh jq flock; do command -v "$cmd" >/dev/null || exit 1; done
script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
common_dir=$(git -C "$script_dir" rev-parse --path-format=absolute --git-common-dir)
M=${DAYDAZE_MAIN:-$(dirname "$common_dir")}
M=$(cd "$M" && pwd -P)
common_dir=$(git -C "$M" rev-parse --path-format=absolute --git-common-dir)
export GH_REPO=${GH_REPO:-$(git -C "$M" remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')}
git -C "$M" fetch -q origin '+refs/heads/main:refs/remotes/origin/main'
errors=0

clean_worktree() {
  local status ignored file
  if ! status=$(git -C "$1" status --porcelain); then return 1; fi
  [[ -z "$status" ]] || return 1
  if ! ignored=$(git -C "$1" ls-files --others --ignored --exclude-standard); then return 1; fi
  while IFS= read -r file; do
    [[ -n "$file" ]] || continue
    # Only the standard shared dependency/cache symlinks are disposable.
    if [[ ( "$file" == node_modules || "$file" == .cache ) && -L "$1/$file" ]] &&
       [[ $(readlink -f "$1/$file") == "$M/$file" ]]; then continue; fi
    return 1
  done <<< "$ignored"
}

eligible() {
  local branch=$1 tip=$2 prs
  # Explicit pagination and repository identity prevent fork/name collisions.
  if ! prs=$(gh api --paginate --slurp \
    "repos/$GH_REPO/pulls?state=all&head=${GH_REPO%%/*}:$branch&per_page=100"); then
    echo "ERROR: PR lookup failed for $branch" >&2
    return 2
  fi
  if jq -e --arg repo "$GH_REPO" --arg branch "$branch" \
    'any(.[][]; .head.repo.full_name == $repo and .head.ref == $branch and .state == "open")' \
    <<< "$prs" >/dev/null; then return 1; fi
  if git -C "$M" merge-base --is-ancestor "$tip" origin/main; then return 0; fi
  # A squash-merged or explicitly closed PR can cover a non-ancestor tip.
  jq -e --arg repo "$GH_REPO" --arg branch "$branch" --arg tip "$tip" \
    'any(.[][]; .head.repo.full_name == $repo and .head.ref == $branch and .head.sha == $tip and .state == "closed")' \
    <<< "$prs" >/dev/null
}

prune_worktree() {
  local wt_path=$1 branch=$2 locked=$3 tip result
  [[ "$wt_path" == "$M/.worktrees/"* && "$wt_path" != "$M" ]] || return 0
  [[ -n "$branch" && "$branch" != main && "$locked" == 0 && -d "$wt_path" ]] || return 0
  if ! clean_worktree "$wt_path"; then echo "KEEP: $wt_path (dirty, ignored data, or unknown status)"; return 0; fi
  if ! tip=$(git -C "$wt_path" rev-parse HEAD); then errors=1; return 0; fi
  if eligible "$branch" "$tip"; then :; else
    result=$?; ((result != 2)) || errors=1
    echo "KEEP: $wt_path ($branch)"; return 0
  fi
  if ((apply == 0)); then echo "WOULD PRUNE: $wt_path ($branch)"; return 0; fi
  # Repeat checks after network I/O. Never force removal: Git checks again.
  if ! clean_worktree "$wt_path" || [[ $(git -C "$wt_path" rev-parse HEAD) != "$tip" ]] ||
     [[ $(git -C "$wt_path" symbolic-ref --short HEAD) != "$branch" ]]; then
    echo "KEEP: $wt_path (changed during lookup)"; return 0
  fi
  if eligible "$branch" "$tip"; then :; else
    result=$?; ((result != 2)) || errors=1; return 0
  fi
  if git -C "$M" worktree remove "$wt_path"; then
    # Compare-and-delete cannot remove new commits made since eligibility checks.
    if git -C "$M" update-ref -d "refs/heads/$branch" "$tip"; then
      echo "PRUNED: $wt_path ($branch)"
    else errors=1; fi
  else errors=1; fi
}

process_worktree() {
  local lock_fd lock_key
  lock_key=$(printf '%s' "$1" | sha256sum | cut -c1-16)
  exec {lock_fd}>"$common_dir/daydaze-cleanup-$lock_key.lock"
  if flock -n "$lock_fd"; then prune_worktree "$@"; else echo "KEEP: $1 (active landing)"; fi
  exec {lock_fd}>&-
}

wt_path=''; branch=''; locked=0
while IFS= read -r line; do
  case "$line" in
    '') process_worktree "$wt_path" "$branch" "$locked"; wt_path=''; branch=''; locked=0 ;;
    worktree\ *) wt_path=${line#worktree } ;;
    branch\ refs/heads/*) branch=${line#branch refs/heads/} ;;
    locked|locked\ *) locked=1 ;;
  esac
done < <(git -C "$M" worktree list --porcelain)
[[ -z "$wt_path" ]] || process_worktree "$wt_path" "$branch" "$locked"
exit "$errors"
