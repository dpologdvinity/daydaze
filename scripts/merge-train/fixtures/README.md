# scripts/merge-train/fixtures

Recorded GitHub API responses (JSON) that the merge train's tests replay through
an injected `gh` runner, so nothing touches the network. They feed
`../github.test.ts` and `../tick.test.ts`.

| File                                                | What it is                                                                 |
| --------------------------------------------------- | -------------------------------------------------------------------------- |
| `ready-prs.json`                                    | The GraphQL open-PR page `readyPrs` and `trainHolders` read                |
| `pr-files.json`                                     | A pull request's changed files (`pulls/<n>/files`)                         |
| `compare-commits.json`                              | A compare response used by `mainSince` and `changedFiles`                  |
| `tests-runs.json`                                   | The `Tests` workflow runs listed for a head                                |
| `tested-base-4001.json`, `-4002.json`, `-4003.json` | `tested-base` artifacts of three runs, to pick the base a PR was tested on |
