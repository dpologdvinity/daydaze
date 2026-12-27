#!/usr/bin/env bash
# shot-carry-over.sh <head-sha> "<pr shots>": prints GITHUB_OUTPUT lines for a
# PR head: `patch-id=<id>` (the patch id of the PR's own diff on top of the
# main it last merged, edits inside a merge commit included, which the gate
# records with the shots it approved) and, when the head only merges main into
# the PR and an earlier approved run covers it, `carried=<run id>`. The
# decision is in shot-carry-over.ts; this gathers its inputs. Any failure
# prints less (never `carried`), so the PR gets a fresh capture and approval.
# Nothing but those lines reaches stdout. Needs GH_TOKEN, GH_REPO, HEAD_REF
# (the PR branch), PR (its number); APPROVALS (default /tmp/approvals) is the download folder.
set -uo pipefail
head=${1:?head sha}
shots=${2-}
approvals=${APPROVALS:-/tmp/approvals}

# patch id of the diff <base>...<tip>; fails when the API or git does
patch_id() {
  local id
  id=$(gh api -H 'Accept: application/vnd.github.diff' "repos/$GH_REPO/compare/$1...$2" | git patch-id --stable | cut -d' ' -f1) || return 1
  [ -n "$id" ] && echo "$id"
}

# the trusted earlier runs' approvals ($2 = the PR head before this merge)
# into $approvals; which runs to trust is decided in shot-carry-over.ts
download_approvals() {
  local runs run
  runs=$(mktemp)
  rm -rf "$approvals"
  gh api "repos/$GH_REPO/actions/runs?branch=${HEAD_REF:?}&event=pull_request&status=success&per_page=50" > "$runs" || return 0
  for run in $(node --experimental-strip-types scripts/shots/shot-carry-over.ts runs "$runs" "$GH_REPO" "$1" "${PR:?}"); do
    gh run download "$run" -R "$GH_REPO" -n shot-approval -D "$approvals/$run" > /dev/null 2>&1 || true
  done
}

lookup() {
  local p1 p2 id delta pr_files
  read -r p1 p2 < <(gh api "repos/$GH_REPO/commits/$head" -q '[.parents[].sha] | join(" ")') || return 1
  [ -n "$p1" ] || return 1
  # a catch-up head: a merge whose second parent is already on main
  if [ -n "${p2:-}" ] && case $(gh api "repos/$GH_REPO/compare/$p2...main" -q .status 2> /dev/null) in ahead | identical) true ;; *) false ;; esac; then
    # head, not p1: an edit made inside the merge commit changes the PR's diff
    id=$(patch_id "$p2" "$head") || return 1
  else
    id=$(patch_id main "$head") || return 1
    echo "patch-id=$id"
    return 0
  fi
  echo "patch-id=$id"
  [ -n "$shots" ] || return 0
  delta=$(mktemp)
  # the files main brought in since the PR last merged it; a rename lists the old
  # path too, so the room that lost the file counts as changed
  gh api --paginate "repos/$GH_REPO/compare/$p1...$p2" -q '.files[] | .filename, (.previous_filename // empty)' > "$delta" || return 0
  download_approvals "$p1"
  # the PR's file count: past the compare cap its diff may be cut off (shot-carry-over.ts)
  pr_files=$(bash scripts/pr-files.sh "${PR:?}" | wc -l) || return 0
  run=$(node --experimental-strip-types scripts/shots/shot-carry-over.ts "$id" "$shots" "$delta" "$approvals" "$pr_files") || return 0
  [ -n "$run" ] && echo "carried=$run"
  return 0
}

out=$(lookup) || echo "shot-carry-over: lookup failed, capturing fresh" >&2
[ -n "$out" ] && echo "$out"
exit 0
