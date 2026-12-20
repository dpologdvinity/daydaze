#!/bin/bash
# prune-worktrees.sh [--apply]: remove clean .worktrees/<name> directories and
# delete their local branches when the branch has no open PR and either its
# latest PR is MERGED/CLOSED or the branch is already an ancestor of
# origin/main. Dry-run by default; pass --apply to remove anything.
set -euo pipefail

apply=0
while (($# > 0)); do
  case "$1" in
    --apply)
      apply=1
      ;;
    -h|--help)
      cat <<'EOF'
Usage: prune-worktrees.sh [--apply]

List (dry-run by default) or remove clean .worktrees/<name> directories whose
branch has no open PR and either its latest PR is MERGED or CLOSED, or the
branch is already an ancestor of origin/main, then delete each local branch.

Options:
  --apply    Actually remove eligible worktrees and delete their local branches.
  -h, --help Show this help message.
EOF
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      echo "Usage: prune-worktrees.sh [--apply]" >&2
      exit 2
      ;;
  esac
  shift
done

for cmd in git gh jq; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: required command not found: $cmd" >&2
    exit 1
  fi
done

if [[ -n "${DAYDAZE_MAIN:-}" ]]; then
  M=$(cd "$DAYDAZE_MAIN" && pwd -P)
else
  script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
  common_dir=$(git -C "$script_dir" rev-parse --path-format=absolute --git-common-dir)
  M=$(cd "$(dirname "$common_dir")" && pwd -P)
fi

if [[ ! -d "$M/.git" && ! -f "$M/.git" ]]; then
  echo "ERROR: $M is not a git repository" >&2
  exit 1
fi

cd "$M"
export GH_REPO=${GH_REPO:-$(git -C "$M" remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')}

git -C "$M" fetch -q origin main

pruned=0
skipped_dirty=0
kept=0

process_worktree() {
  local wt_path=$1
  local branch=$2
  local locked=$3
  local name

  [[ -n "$wt_path" ]] || return 0
  # Never touch the main checkout or anything outside .worktrees/
  [[ "$wt_path" != "$M" ]] || return 0
  [[ "$wt_path" == "$M/.worktrees/"* ]] || return 0

  name=${wt_path#"$M/.worktrees/"}

  if [[ "$locked" == "1" ]]; then
    printf 'LOCKED: skipping %s\n' "$name"
    return 0
  fi

  if [[ -z "$branch" ]]; then
    printf 'DETACHED: skipping %s\n' "$name"
    return 0
  fi

  # Never touch main
  if [[ "$branch" == "main" ]]; then
    printf 'PROTECTED: skipping %s (%s)\n' "$name" "$branch"
    return 0
  fi

  if [[ ! -d "$wt_path" ]]; then
    printf 'MISSING: skipping %s (%s)\n' "$name" "$branch"
    return 0
  fi

  if [[ -n "$(git -C "$wt_path" status --porcelain)" ]]; then
    printf 'DIRTY: skipping %s (%s)\n' "$name" "$branch"
    skipped_dirty=$((skipped_dirty + 1))
    return 0
  fi

  local prs
  if ! prs=$(gh pr list --head "$branch" --state all --limit 50 --json number,state,updatedAt); then
    printf 'ERROR: gh pr list failed for %s (%s); skipping\n' "$name" "$branch" >&2
    return 0
  fi

  local has_open
  has_open=$(jq -r 'any(.[]; .state == "OPEN")' <<< "$prs")
  if [[ "$has_open" == "true" ]]; then
    kept=$((kept + 1))
    return 0
  fi

  local latest latest_state="" latest_num=""
  latest=$(jq -r 'sort_by(.updatedAt) | reverse | .[0] | if . then "\(.state) \(.number)" else "" end' <<< "$prs")
  if [[ -n "$latest" ]]; then
    latest_state=${latest%% *}
    latest_num=${latest#* }
  fi

  local reason=""
  if [[ "$latest_state" == "MERGED" || "$latest_state" == "CLOSED" ]]; then
    reason="PR #$latest_num $latest_state"
  elif git -C "$M" merge-base --is-ancestor "refs/heads/$branch" "refs/remotes/origin/main" 2>/dev/null; then
    reason="ancestor of origin/main"
  else
    kept=$((kept + 1))
    return 0
  fi

  if ((apply == 1)); then
    printf 'PRUNING: %s (%s) [%s]\n' "$name" "$branch" "$reason"
    if git -C "$M" worktree remove --force "$wt_path"; then
      git -C "$M" branch -D "$branch" >/dev/null
      pruned=$((pruned + 1))
    else
      printf 'ERROR: failed to remove worktree %s; keeping branch %s\n' "$wt_path" "$branch" >&2
    fi
  else
    printf 'WOULD PRUNE: %s (%s) [%s]\n' "$name" "$branch" "$reason"
    pruned=$((pruned + 1))
  fi
}

wt_path=""
branch=""
locked=0
while IFS= read -r line; do
  if [[ -z "$line" ]]; then
    process_worktree "$wt_path" "$branch" "$locked"
    wt_path=""
    branch=""
    locked=0
    continue
  fi
  case "$line" in
    worktree\ *)
      wt_path=${line#worktree }
      ;;
    branch\ refs/heads/*)
      branch=${line#branch refs/heads/}
      ;;
    locked|locked\ *)
      locked=1
      ;;
  esac
done < <(git -C "$M" worktree list --porcelain)

if [[ -n "$wt_path" ]]; then
  process_worktree "$wt_path" "$branch" "$locked"
fi

if ((apply == 1)); then
  printf 'Done: pruned %d worktree(s), kept %d, skipped %d dirty.\n' "$pruned" "$kept" "$skipped_dirty"
else
  printf 'Dry-run: %d worktree(s) eligible to prune, %d kept, %d dirty. Re-run with --apply to remove.\n' "$pruned" "$kept" "$skipped_dirty"
fi
