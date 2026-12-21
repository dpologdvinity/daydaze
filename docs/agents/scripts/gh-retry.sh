#!/usr/bin/env bash
# gh-retry.sh <gh args...>: runs `gh` and retries when GitHub rate-limits it.
# All agents share one 5000-an-hour account limit, so a burst from many agents
# blocks dispatch and review reads (agent-rules.md).
#
# Retried: primary limits (HTTP 403/429 "rate limit exceeded", or a GraphQL
# RATE_LIMITED error inside a successful response) wait for that quota's reset;
# secondary/abuse limits have no reset time and back off 60 s * attempt. Every
# wait gets 0-14 s of jitter so agents do not retry in step. Other failures pass
# through unchanged. Env: GH_RETRY_TRIES (4), GH_RETRY_MAX_WAIT (900 s: if the
# reset is farther away, fail now with the original error instead of retrying).
set -u
tries=${GH_RETRY_TRIES:-4}
max_wait=${GH_RETRY_MAX_WAIT:-900}
err=$(mktemp)
trap 'rm -f "$err"' EXIT
resource=core
[[ "${1:-}" == api && "${2:-}" == graphql ]] && resource=graphql

for ((i = 1; i <= tries; i++)); do
  out=$(gh "$@" 2>"$err")
  rc=$?
  all="$out$(<"$err")"
  limited=0
  # HTTP 403 is also a plain permission error, so match the rate-limit text.
  grep -qiE 'rate limit|abuse detection|HTTP 429|RATE_LIMITED' <<<"$all" && limited=1
  if ((limited == 0)); then
    printf '%s\n' "$out"
    cat "$err" >&2
    exit "$rc"
  fi
  if ((i == tries)); then break; fi
  if grep -qiE 'secondary|abuse detection' <<<"$all"; then
    wait=$((60 * i))
  else
    reset=$(gh api rate_limit -q ".resources.$resource.reset" 2>/dev/null || echo 0)
    wait=$((reset - $(date +%s) + 5))
    ((wait < 1)) && wait=$((60 * i)) # reset unknown or already passed
    if ((wait > max_wait)); then break; fi
  fi
  wait=$((wait + RANDOM % 15))
  echo "gh-retry: rate limited, sleeping ${wait}s (try $i/$tries)" >&2
  sleep "$wait"
done
printf '%s\n' "$out"
cat "$err" >&2
exit "$([ "$rc" -ne 0 ] && echo "$rc" || echo 1)"
