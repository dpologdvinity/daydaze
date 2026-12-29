# docs/agents/scripts

Shell and Python helpers for running many agents in parallel git worktrees. They are described in the workflow in [`../README.md`](../README.md) and the rules in [`../../../AGENTS.md`](../../../AGENTS.md).

## Files

| File | What it does |
| --- | --- |
| `setup-git.sh` | Run once per clone: raises git's ref lock timeouts (`core.filesRefLockTimeout`, `core.packedRefsTimeout`) so parallel fetches from several worktrees do not fail with "cannot lock ref" |
| `land.sh` | `land.sh <branch> <worktree-name> <message>`: pushes the branch, opens its PR (reusing one that exists), turns on auto-merge, waits for GitHub to merge it, then removes the worktree and the local and remote branch. It first waits (up to 30 minutes) for CodeRabbit and Sourcery to review the head with every thread resolved. GitHub waits for the required checks, including [screenshot review](../README.md#screenshot-review). It stops on a conflict, a failed check or a refused auto-merge |
| `gh-retry.sh` | `gh-retry.sh <gh args...>`: runs `gh`, and on a rate-limit error (primary or secondary limit, HTTP 429, or a GraphQL `RATE_LIMITED` error) sleeps until the quota resets, then retries (`GH_RETRY_TRIES`, default 4; `GH_RETRY_MAX_WAIT` cap, default 900 s). Other errors pass through |
| `prune-worktrees.sh` | `prune-worktrees.sh [--apply]`: lists (dry run) or removes clean agent worktrees whose branch is merged or closed with no open PR, keeping any with local-only data or an active `land.sh` |
| `rename-session.sh` | `rename-session.sh <title\|Issue #N\|PR #N>`: renames the current Antigravity session; a Python script, and a silent no-op outside Antigravity |
| `gh-watch-guard.sh` | Claude Code `PreToolUse` hook: blocks `gh pr checks --watch` and `gh run watch` unless `--interval` is 60 s or more, to protect the shared GitHub API limit |
| `keepboth.sh` | `keepboth.sh <files...>`: resolves additive merge conflicts by deleting the conflict markers, keeping both sides |
| `union_assets.py` | `union_assets.py <file>`: resolves merge conflicts in a Markdown table by keeping both sides' rows without duplicates |

## Notes

- `land.sh` never pushes to `main` directly; the merge gate is GitHub's. Pull the branch (`git pull --no-rebase`) before pushing it yourself.
- Check the result of `keepboth.sh` and `union_assets.py`: they are only right when both sides of every conflict are meant to stay.
