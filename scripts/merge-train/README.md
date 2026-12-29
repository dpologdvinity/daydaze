# scripts/merge-train

The merge train: groups green, auto-merge-armed PRs that cannot affect each
other, checks their combination once and posts the required `merge-train`
check. Off until `MERGE_TRAIN_LIVE=true`; driven by `merge-train.yml`. Each
`*.test.ts` runs under `npm test`.

| File             | What it does                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `plan.ts`        | Pure decisions: the largest independent group and bisecting a red group                                            |
| `interact.ts`    | A PR's footprint (files, game code, browser tests) and whether two PRs interact                                    |
| `github.ts`      | GitHub adapter over an injected `gh` runner; every response is type-guarded                                        |
| `tick.ts`        | One tick in three phases (`plan`, `check`, `post`) run as separate workflow jobs                                   |
| `check-group.sh` | Merges a group onto `main` in a temporary worktree and runs the CI commands; exit 0 green, 1 red, 3 infrastructure |
| `fixtures/`      | Recorded GitHub API responses (JSON) that `github.test.ts` and `tick.test.ts` replay                               |
