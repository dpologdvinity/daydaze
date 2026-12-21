#!/usr/bin/env bash
# gh-retry.sh <gh args...>: runs `gh` and retries when GitHub rate-limits it.
# All agents share one 5000-an-hour account limit, so a burst from many agents
# blocks dispatch and review reads (agent-rules.md).
#
# Retried: a failed call whose output names a rate limit (primary: wait for that
# quota's reset; secondary/abuse: no reset time, so back off 60 s * attempt), or
# a successful GraphQL response carrying a structured RATE_LIMITED error. Waits
# get 0-14 s of jitter so agents do not retry in step and never pass
# GH_RETRY_MAX_WAIT (900 s); a reset farther away fails at once with the original
# error. Output is replayed byte for byte; stdin, read only when an arg asks for
# it, is replayed on every attempt.
# Env: GH_RETRY_TRIES (positive integer, default 4).
set -u
tries=${GH_RETRY_TRIES:-4}
max_wait=${GH_RETRY_MAX_WAIT:-900}
[[ "$tries" =~ ^[1-9][0-9]*$ ]] || { echo "gh-retry: GH_RETRY_TRIES must be a positive integer" >&2; exit 2; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# Read stdin only when gh is told to (`--input -`, `--body-file -`, `-F f=@-`):
# an agent shell's open pipe never closes, so an unconditional `cat` would hang.
: >"$tmp/in"
prev=
for a in "$@"; do
  case "$prev $a" in
    --input\ - | --*-file\ -) ;;                 # `--input -`, `--body-file -`
    *\ --input=- | *\ --*-file=- | *\ *=@-) ;; # `--input=-`, `-F f=@-`
    *) prev=$a; continue ;;                      # a literal `-` (`--title -`) is not stdin
  esac
  cat >"$tmp/in" # a pipe is read once, so keep it for the retries
  break
done

# Quota that the call draws from, for the reset lookup.
resource=core
for a in "$@"; do
  case "$a" in graphql) resource=graphql ;; search) resource=search ;; esac
done

for ((i = 1; i <= tries; i++)); do
  gh "$@" <"$tmp/in" >"$tmp/out" 2>"$tmp/err"
  rc=$?
  limited=0
  if ((rc != 0)); then
    # A bare HTTP 403 is also a permission error, so match the rate-limit text.
    grep -qiE 'rate limit|abuse detection|HTTP 429|RATE_LIMITED' "$tmp/out" "$tmp/err" && limited=1
  elif [ "$resource" = graphql ] && grep -qE '"type" ?: ?"RATE_LIMITED"' "$tmp/out"; then
    limited=1
  fi
  if ((limited == 0 || i == tries)); then break; fi
  if grep -qiE 'secondary|abuse detection' "$tmp/out" "$tmp/err"; then
    wait=$((60 * i))
  else
    reset=$(gh api rate_limit -q ".resources.$resource.reset" 2>/dev/null || echo 0)
    wait=$((reset - $(date +%s)))
    ((wait > max_wait)) && break
    ((wait < 1)) && wait=$((60 * i)) # reset unknown or already passed
    wait=$((wait + 5))
  fi
  wait=$((wait + RANDOM % 15))
  ((wait > max_wait)) && wait=$max_wait
  echo "gh-retry: rate limited, sleeping ${wait}s (try $i/$tries)" >&2
  sleep "$wait"
done
cat "$tmp/out"
cat "$tmp/err" >&2
if ((rc == 0 && limited == 1)); then exit 1; fi
exit "$rc"
