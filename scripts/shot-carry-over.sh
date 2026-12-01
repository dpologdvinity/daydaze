#!/usr/bin/env bash
# shot-carry-over.sh <head-sha> "<pr shots>": prints GITHUB_OUTPUT lines for a
# PR head: `patch-id=<id>` (the patch id of the PR's own diff, which the gate
# records with the shots it approved) and, when the head only merges main into
# the PR and an earlier approved run covers it, `carried=<run id>`. The
# decision is in shot-carry-over.ts; this gathers its inputs. Any failure
# prints less (never `carried`), so the PR gets a fresh capture and approval.
# Nothing but those lines reaches stdout. Needs GH_TOKEN, GH_REPO, HEAD_REF
# (the PR branch); APPROVALS (default /tmp/approvals) is the download folder.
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

# earlier approvals of the PR branch into $approvals, newest run first
download_approvals() {
  local run
  rm -rf "$approvals"
  for run in $(gh run list -R "$GH_REPO" --workflow pr-screenshots.yml --branch "${HEAD_REF:?}" --event pull_request --status success -L 20 --json databaseId -q '.[].databaseId'); do
    gh run download "$run" -R "$GH_REPO" -n shot-approval -D "$approvals/$run" > /dev/null 2>&1 || true
  done
}

lookup() {
  local p1 p2 id delta
  read -r p1 p2 < <(gh api "repos/$GH_REPO/commits/$head" -q '[.parents[].sha] | join(" ")') || return 1
  [ -n "$p1" ] || return 1
  # a catch-up head: a merge whose second parent is already on main
  if [ -n "${p2:-}" ] && case $(gh api "repos/$GH_REPO/compare/$p2...main" -q .status 2> /dev/null) in ahead | identical) true ;; *) false ;; esac; then
    id=$(patch_id "$p2" "$p1") || return 1
  else
    id=$(patch_id main "$head") || return 1
    echo "patch-id=$id"
    return 0
  fi
  echo "patch-id=$id"
  [ -n "$shots" ] || return 0
  delta=$(mktemp)
  # the files main brought in since the PR last merged it
  gh api --paginate "repos/$GH_REPO/compare/$p1...$p2" -q '.files[].filename' > "$delta" || return 0
  download_approvals
  run=$(node --experimental-strip-types scripts/shot-carry-over.ts "$id" "$shots" "$delta" "$approvals") || return 0
  [ -n "$run" ] && echo "carried=$run"
  return 0
}

out=$(lookup) || echo "shot-carry-over: lookup failed, capturing fresh" >&2
[ -n "$out" ] && echo "$out"
exit 0
