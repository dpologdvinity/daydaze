#!/usr/bin/env bash
# Recomputes one issue's status label for issue-status.yml: "status: closed"
# when the issue is closed, "status: in progress" while an open pull request
# from this repository links it ("Closes #n", "Fixes #n", "Resolves #n" or
# "Refs #n"), otherwise "status: to do". With KEEP_MANUAL=true an open issue
# an agent marked in progress by hand keeps that label. It reads the issue and
# the open PRs right before writing, so the result never depends on event order.
# Needs GH_TOKEN, REPO and ISSUE; run under bash -eo pipefail.
set -eo pipefail

# read everything now, inside this issue's queue, right before writing
state=$(gh api "repos/$REPO/issues/$ISSUE" --jq 'select(.pull_request == null) | .state' 2>/dev/null || true)
[ -n "$state" ] || exit 0 # a pull request, or missing
current=$(gh api "repos/$REPO/issues/$ISSUE" --jq '.labels[].name')
if [ "$state" = closed ]; then
  want="status: closed"
else
  linked=$(gh pr list -R "$REPO" --state open --limit 200 --json body,isCrossRepository \
    -q "[.[] | select(.isCrossRepository | not) | select(.body | test(\"(?i)(close[sd]?|fix(e[sd])?|resolve[sd]?|refs?):?\\\\s+#$ISSUE\\\\b\"))] | length")
  if [ "$linked" -gt 0 ]; then
    want="status: in progress"
  elif [ "$KEEP_MANUAL" = true ] && grep -qxF "status: in progress" <<<"$current"; then
    want="status: in progress"
  else
    want="status: to do"
  fi
fi
if ! grep -qxF "$want" <<<"$current"; then
  gh api -X POST "repos/$REPO/issues/$ISSUE/labels" -f "labels[]=$want" > /dev/null
fi
for label in "status: to do" "status: in progress" "status: closed"; do
  if [ "$label" != "$want" ] && grep -qxF "$label" <<<"$current"; then
    gh api -X DELETE "repos/$REPO/issues/$ISSUE/labels/$(jq -rn --arg l "$label" '$l|@uri')" > /dev/null
  fi
done
