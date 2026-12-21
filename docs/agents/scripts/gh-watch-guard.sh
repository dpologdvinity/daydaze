#!/usr/bin/env bash
# gh-watch-guard.sh: Claude Code PreToolUse hook for Bash (.claude/settings.json).
# Blocks `gh pr checks --watch` and `gh run watch` unless they pass
# `--interval` (or `-i`) of 60 seconds or more. Their defaults poll every
# 10 s and 3 s, and every agent shares one 5000-an-hour GitHub API limit, so
# a few default watchers starve everyone (seen 2026-12-20). Exit 2 blocks the
# call and shows stderr to the agent; any other command passes untouched.
# Input: the hook's JSON on stdin, with the command in .tool_input.command.
set -o pipefail
cmd=$(jq -r '.tool_input.command // empty' 2>/dev/null) || exit 0
# Fast path: most Bash calls never mention a watcher.
[[ $cmd == *"gh "* && $cmd == *watch* ]] || exit 0
# Join backslash-continued lines so a wrapped watcher keeps its flags.
cmd=${cmd//$'\\\n'/ }
# A watcher where a command starts: at a line start or after ; & | ( or $(,
# behind optional VAR=value, a wrapper like timeout or nice, and -R/--repo.
# Mentions inside quotes (commit messages, grep patterns) do not match.
# shortcut: a heredoc line that starts with a watcher still matches; write
# that text to a file another way if it ever trips.
start='(^|[;&|(])[[:space:]]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*'
wrap='((timeout|nice|nohup|env|time|command|exec)([[:space:]]+[^[:space:];&|]+)*[[:space:]]+)?'
watcher='gh[[:space:]]+((-R|--repo)[=[:space:]]*[^[:space:]]+[[:space:]]+)?(pr[[:space:]]+checks|run[[:space:]]+watch)[^;&|]*'
# One segment per watcher, split at ; & | so each is judged on its own flags.
while IFS= read -r seg; do
  [[ $seg =~ (^|[[:space:]])--watch([[:space:]=]|$) || $seg =~ run[[:space:]]+watch ]] || continue
  secs=$(grep -oE -- '(--interval[= ]+|-i *)[0-9]+' <<< "$seg" | grep -oE '[0-9]+$' | tail -1)
  if [[ -z $secs ]] || (( 10#$secs < 60 )); then
    echo "Blocked: '$seg' polls GitHub every few seconds and drains the shared API limit." >&2
    echo "Add --interval 120 (60 at least), or use one long sleep and a single check." >&2
    exit 2
  fi
done < <(grep -oE "$start$wrap$watcher" <<< "$cmd")
exit 0
