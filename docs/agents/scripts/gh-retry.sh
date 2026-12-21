#!/usr/bin/env bash
# gh-retry.sh <gh args...>: runs `gh` and, on a rate-limit failure (HTTP 403/429
# "rate limit"), sleeps until the quota resets (capped) and retries. All agents share one
# 5000-an-hour account limit, so a burst from many agents blocks dispatch and
# review reads. Other failures pass through unchanged. See agent-rules.md.
set -u
max_wait=${GH_RETRY_MAX_WAIT:-900} # seconds; give up past this
tries=${GH_RETRY_TRIES:-4}
for ((i = 1; i <= tries; i++)); do
  out=$(gh "$@" 2>&1) && { printf '%s\n' "$out"; exit 0; }
  rc=$?
  if ! grep -qiE 'rate limit|HTTP 429|secondary rate' <<<"$out"; then
    printf '%s\n' "$out" >&2
    exit "$rc"
  fi
  reset=$(gh api rate_limit -q .resources.core.reset 2>/dev/null || echo 0)
  wait=$((reset - $(date +%s) + 5))
  # The secondary limit has no reset time: back off 60 s * attempt instead.
  ((wait < 1 || wait > max_wait)) && wait=$((60 * i))
  ((wait > max_wait)) && wait=$max_wait
  echo "gh-retry: rate limited, sleeping ${wait}s (try $i/$tries)" >&2
  sleep "$wait"
done
printf '%s\n' "$out" >&2
exit 1
