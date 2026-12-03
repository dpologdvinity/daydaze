// Tests for the merge train tick (tick.ts) against a fake GitHub: a small
// world of pull requests that answers each `gh` call the adapter makes, and a
// fake group check. Files are docs paths so footprints depend only on the
// names (no browser test map needed).

import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import type { Gh } from "./github.ts";
import {
  checkPhase,
  parsePlan,
  parseResult,
  planPhase,
  postPhase,
  runTick,
  verdictFor,
  type Plan,
  type TickDeps,
} from "./tick.ts";

const REPO = "dpologdvinity/daydaze";
const sha = (n: number): string => n.toString(16).padStart(40, "0");

interface World {
  main: string;
  prs: Array<{
    number: number;
    head: string;
    base: string | undefined;
    files: string[];
    message?: string;
    /** The train's check on the head, if any. */
    train?: {
      result: "SUCCESS" | "FAILURE";
      checkedMain: string;
      group: number[];
      attempt?: 1 | 2;
    };
    ready?: boolean;
  }>;
  /** Files `main` gained since a base. */
  delta: Record<string, string[]>;
  /** PR numbers merged on main after a sha. */
  since: Record<string, number[]>;
  /** Fail this call (substring of the joined args). */
  breakOn?: string;
}

/** A fake gh answering the calls the tick makes from `world`. */
function fakeGh(world: World) {
  const writes: string[][] = [];
  const graphqlReads: string[][] = [];
  const gh: Gh = async (args) => {
    const line = args.join(" ");
    if (world.breakOn !== undefined && line.includes(world.breakOn))
      throw new Error("boom");
    if (args.includes("POST") || args.includes("PUT")) {
      writes.push([...args]);
      return "{}";
    }
    const gitCommit = /git\/commits\/(\w+)$/.exec(line);
    if (gitCommit) {
      const pr = world.prs.find((p) => p.head === gitCommit[1]);
      return JSON.stringify({ message: pr?.message ?? "feat: change" });
    }
    if (/repos\/[^/]+\/[^/]+\/commits\/main$/.test(line))
      return JSON.stringify({ sha: world.main });
    if (args[1] === "graphql") {
      graphqlReads.push([...args]);
      const nodes = world.prs.map((p) => {
        const done = (
          name: string,
          conclusion: string,
          text: string | null,
        ) => ({
          __typename: "CheckRun",
          name,
          status: "COMPLETED",
          conclusion,
          startedAt: "2026-12-01T09:00:00Z",
          completedAt: `2026-12-01T10:${String(p.number).padStart(2, "0")}:00Z`,
          text,
        });
        const contexts = [
          done("ci", p.ready === false ? "FAILURE" : "SUCCESS", null),
        ];
        if (p.train)
          contexts.push(
            done(
              "merge-train",
              p.train.result,
              JSON.stringify({
                checkedMain: p.train.checkedMain,
                group: p.train.group,
                ...(p.train.attempt && { attempt: p.train.attempt }),
              }),
            ),
          );
        return {
          number: p.number,
          isDraft: false,
          isCrossRepository: false,
          mergeable: "MERGEABLE",
          headRefOid: p.head,
          headRefName: `feat/${p.number}`,
          autoMergeRequest: { enabledAt: "2026-12-01T09:00:00Z" },
          reviewThreads: { pageInfo: { hasNextPage: false }, nodes: [] },
          commits: {
            nodes: [
              {
                commit: {
                  oid: p.head,
                  statusCheckRollup: {
                    contexts: {
                      pageInfo: { hasNextPage: false },
                      nodes: contexts,
                    },
                  },
                },
              },
            ],
          },
        };
      });
      return JSON.stringify({
        data: {
          repository: {
            pullRequests: { pageInfo: { hasNextPage: false }, nodes },
          },
        },
      });
    }
    let m = /workflows\/playwright\.yml\/runs.*head_sha=(\w+)/.exec(line);
    if (m) {
      const pr = world.prs.find((p) => p.head === m?.[1]);
      return JSON.stringify({
        workflow_runs: pr
          ? [
              {
                id: pr.number,
                path: ".github/workflows/playwright.yml",
                head_sha: pr.head,
                head_repository: { full_name: REPO },
                pull_requests: [{ number: pr.number }],
              },
            ]
          : [],
      });
    }
    if (args[0] === "run") {
      const pr = world.prs.find((p) => p.number === Number(args[2]));
      if (pr?.base === undefined)
        throw new Error("no valid artifacts found to download");
      writeFileSync(
        join(args[args.indexOf("-D") + 1] ?? "", "tested-base.json"),
        JSON.stringify({ pr: pr.number, head: pr.head, base: pr.base }),
      );
      return "";
    }
    m = /compare\/(\w+)\.\.\.(\w+)$/.exec(line);
    if (m && m[2] === "main") {
      const nums = world.since[m[1] ?? ""] ?? [];
      const commits = nums.map((n, i) => ({
        sha: sha(0xa000 + i),
        commit: { message: `Merge pull request #${n} from x/y` },
        parents: [
          { sha: i === 0 ? (m?.[1] ?? "") : sha(0xa000 + i - 1) },
          { sha: sha(0xb000 + i) },
        ],
      }));
      return JSON.stringify([
        {
          status: nums.length ? "ahead" : "identical",
          total_commits: nums.length,
          commits,
        },
      ]);
    }
    if (m)
      return JSON.stringify({
        files: (world.delta[m[1] ?? ""] ?? []).map((filename) => ({
          filename,
        })),
      });
    m = /pulls\/(\d+)\/files$/.exec(line);
    if (m) {
      const pr = world.prs.find((p) => p.number === Number(m?.[1]));
      return JSON.stringify([
        (pr?.files ?? []).map((filename) => ({ filename, status: "modified" })),
      ]);
    }
    throw new Error(`unexpected gh call: ${line}`);
  };
  return { gh, writes, graphqlReads };
}

let saved: string | undefined;
beforeEach(() => {
  saved = process.env.GH_REPO;
  process.env.GH_REPO = REPO;
});
afterEach(() => {
  if (saved === undefined) delete process.env.GH_REPO;
  else process.env.GH_REPO = saved;
});

const MAIN = sha(0x1000);
const pr = (
  number: number,
  files: string[],
  extra: Partial<World["prs"][number]> = {},
) => ({
  number,
  head: sha(number),
  base: sha(0x900),
  files,
  ...extra,
});
/** The `name=...` / `conclusion=...` / `head_sha=...` form values of a check-run post. */
const form = (call: string[], key: string): string | undefined =>
  call.find((a) => a.startsWith(`${key}=`))?.slice(key.length + 1);

function setup(world: World, check: TickDeps["check"] = async () => true) {
  const { gh, writes, graphqlReads } = fakeGh(world);
  const lander = fakeGh(world);
  const logs: string[] = [];
  const checks: Array<[string, readonly string[]]> = [];
  const deps: TickDeps = {
    gh,
    lander: lander.gh,
    requiredChecks: ["ci"],
    check: async (main, heads) => {
      checks.push([main, heads]);
      return check(main, heads);
    },
    // four minutes after PR 1's train check completed (10:01): not yet stalled
    now: () => new Date("2026-12-01T10:05:00Z"),
    map: [],
    specImports: new Set(),
    dryRun: false,
    log: (l) => logs.push(l),
  };
  return {
    deps,
    writes,
    graphqlReads,
    landerWrites: lander.writes,
    logs,
    checks,
  };
}

describe("runTick", () => {
  test("tick: lands a green group", async () => {
    const world: World = {
      main: MAIN,
      prs: [pr(1, ["docs/a.md"]), pr(2, ["docs/b.md"]), pr(3, ["docs/a.md"])],
      delta: { [sha(0x900)]: ["docs/other.md"] },
      since: {},
    };
    const t = setup(world);
    await runTick(t.deps);
    // 1 and 3 share a file: the group is 1 and 2 (the oldest of the tie), checked once
    assert.deepEqual(t.checks, [[MAIN, [sha(1), sha(2)]]]);
    assert.equal(t.writes.length, 2);
    for (const [i, n] of [1, 2].entries()) {
      const w = t.writes[i] ?? [];
      assert.equal(form(w, "name"), "merge-train");
      assert.equal(form(w, "conclusion"), "success");
      assert.equal(form(w, "head_sha"), sha(n));
      assert.deepEqual(JSON.parse(form(w, "output[text]") ?? ""), {
        checkedMain: MAIN,
        group: [1, 2],
      });
    }
    assert.deepEqual(t.landerWrites, []);
  });

  test("tick: bisects a red group and fails the culprit", async () => {
    const world: World = {
      main: MAIN,
      prs: [pr(1, ["docs/a.md"]), pr(2, ["docs/b.md"])],
      delta: {},
      since: {},
    };
    const t = setup(world, async (_m, heads) => !heads.includes(sha(1)));
    await runTick(t.deps);
    const by = (n: number) =>
      t.writes.find((w) => form(w, "head_sha") === sha(n));
    assert.equal(form(by(1) ?? [], "conclusion"), "failure");
    assert.deepEqual(JSON.parse(form(by(1) ?? [], "output[text]") ?? ""), {
      checkedMain: MAIN,
      group: [1],
      attempt: 1, // the first failure: the next tick checks it once more
    });
    assert.equal(form(by(2) ?? [], "conclusion"), "success");
    assert.deepEqual(JSON.parse(form(by(2) ?? [], "output[text]") ?? ""), {
      checkedMain: MAIN,
      group: [2],
    });
  });

  test("tick: a head that moved leaves the whole checked set not posted", async () => {
    const world: World = {
      main: MAIN,
      prs: [pr(1, ["docs/a.md"]), pr(2, ["docs/b.md"])],
      delta: {},
      since: {},
    };
    // PR 1 gets a new commit while the group is being checked
    const t = setup(world, async () => {
      const p = world.prs[0];
      if (p) p.head = sha(0x101);
      return true;
    });
    await runTick(t.deps);
    assert.deepEqual(t.writes, []);
    assert.ok(t.logs.some((l) => l.includes("#1")));
  });

  test("tick: posts no success when main moved while checking", async () => {
    const world: World = {
      main: MAIN,
      prs: [pr(1, ["docs/a.md"])],
      delta: {},
      since: {},
    };
    const t = setup(world, async () => {
      world.main = sha(0x2000);
      return true;
    });
    await runTick(t.deps);
    assert.deepEqual(t.writes, []);
  });

  test("tick: dry run posts nothing", async () => {
    const world: World = {
      main: MAIN,
      prs: [pr(1, ["docs/a.md"]), pr(2, ["docs/a.md"], { base: sha(0x901) })],
      delta: { [sha(0x901)]: ["docs/a.md"] },
      since: {},
    };
    const t = setup(world);
    t.deps.dryRun = true;
    await runTick(t.deps);
    assert.equal(t.checks.length, 1); // the check still runs
    assert.deepEqual(t.writes, []);
    assert.deepEqual(t.landerWrites, []);
    assert.ok(t.logs.some((l) => l.startsWith("would post success on #1")));
  });

  test("tick: an API error posts nothing and throws", async () => {
    const world: World = {
      main: MAIN,
      prs: [pr(1, ["docs/a.md"]), pr(2, ["docs/b.md"])],
      delta: {},
      since: {},
      breakOn: "pulls/2/files",
    };
    const t = setup(world);
    await assert.rejects(runTick(t.deps), /boom/);
    assert.deepEqual(t.writes, []);
    assert.deepEqual(t.checks, []);
  });

  test("tick: updates stale PRs with LANDER-only calls when nothing is in flight", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], { base: sha(0x901) }),
        pr(2, ["docs/a.md"], { base: sha(0x901) }),
        pr(3, ["docs/c.md"], { base: sha(0x901) }),
      ],
      delta: { [sha(0x901)]: ["docs/a.md", "docs/c.md"] },
      since: {},
    };
    const t = setup(world);
    await runTick(t.deps);
    assert.deepEqual(t.checks, []);
    assert.deepEqual(t.writes, []);
    // 1 and 2 conflict, so 1 (older) and 3 update, with the heads they had
    assert.deepEqual(
      t.landerWrites.map((w) => [
        w.join(" ").match(/pulls\/(\d+)/)?.[1],
        form(w, "expected_head_sha"),
      ]),
      [
        ["1", sha(1)],
        ["3", sha(3)],
      ],
    );
  });

  test("tick: an up-to-date PR is logged and the next update still runs", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], { base: sha(0x901) }),
        pr(3, ["docs/c.md"], { base: sha(0x901) }),
      ],
      delta: { [sha(0x901)]: ["docs/a.md", "docs/c.md"] },
      since: {},
    };
    const t = setup(world);
    const real = t.deps.lander;
    const calls: string[] = [];
    t.deps.lander = async (args) => {
      calls.push(args.join(" "));
      if (calls.length === 1)
        throw new Error(
          "Command failed: gh api\ngh: There are no new commits on the base branch. (HTTP 422)",
        );
      return real === undefined ? "{}" : real(args);
    };
    await runTick(t.deps);
    assert.equal(calls.length, 2);
    assert.match(calls[1] ?? "", /pulls\/3\/update-branch/);
    assert.ok(
      t.logs.includes(
        "#1: already up to date with main; it waits for main to move",
      ),
    );
  });

  test("tick: an untested PR that already holds main starts fresh PR checks", async () => {
    const world: World = {
      main: MAIN,
      prs: [pr(1, ["docs/a.md"], { base: undefined })],
      delta: {},
      since: {},
    };
    const t = setup(world);
    const recovery: string[][] = [];
    const refreshed = sha(101);
    t.deps.lander = async (args) => {
      if (args.some((arg) => arg.endsWith("/update-branch")))
        throw new Error(
          "gh: There are no new commits on the base branch. (HTTP 422)",
        );
      recovery.push([...args]);
      return JSON.stringify({
        data: { createCommitOnBranch: { commit: { oid: refreshed } } },
      });
    };
    await runTick(t.deps);
    assert.equal(recovery.length, 1);
    const call = recovery[0] ?? [];
    assert.match(form(call, "query") ?? "", /createCommitOnBranch/);
    assert.match(form(call, "query") ?? "", /fileChanges: \{\}/);
    assert.equal(form(call, "repo"), REPO);
    assert.equal(form(call, "ref"), "refs/heads/feat/1");
    assert.equal(form(call, "head"), sha(1));
    assert.deepEqual(t.checks, []);
    assert.deepEqual(t.writes, []);

    // After the new required checks pass with no artifact, the same recovery
    // commit must not be followed by another one.
    world.prs[0] = pr(1, ["docs/a.md"], {
      head: refreshed,
      base: undefined,
      message: form(call, "message") ?? "",
    });
    await runTick(t.deps);
    assert.equal(recovery.length, 1);
    assert.deepEqual(t.checks, []);
    assert.deepEqual(t.writes, []);

    // The fresh run's artifact is the evidence that allows the normal train.
    world.prs[0] = pr(1, ["docs/a.md"], {
      head: refreshed,
      base: MAIN,
    });
    await runTick(t.deps);
    assert.deepEqual(t.checks, [[MAIN, [refreshed]]]);
    assert.deepEqual(
      t.writes.map((w) => form(w, "conclusion")),
      ["success"],
    );
  });

  test("tick: an update that is a no-op does not hold back the PR it blocked", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        // older, untested, already holds main: its update is a no-op
        pr(1, ["docs/a.md"], {
          base: undefined,
          message: "ci: refresh merge train test evidence",
        }),
        // younger, stale, edits the same file so it conflicts with PR 1
        pr(2, ["docs/a.md"], { base: sha(0x901) }),
      ],
      delta: { [sha(0x901)]: ["docs/a.md"] },
      since: {},
    };
    const t = setup(world);
    const real = t.deps.lander;
    const calls: string[] = [];
    t.deps.lander = async (args) => {
      calls.push(args.join(" "));
      if (/pulls\/1\//.test(args.join(" ")))
        throw new Error(
          "gh: There are no new commits on the base branch. (HTTP 422)",
        );
      return real === undefined ? "{}" : real(args);
    };
    await runTick(t.deps);
    assert.equal(calls.length, 2);
    assert.match(calls[1] ?? "", /pulls\/2\/update-branch/);
  });

  test("tick: does not update while a group is in flight", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          train: { result: "SUCCESS", checkedMain: MAIN, group: [1] },
        }),
        pr(2, ["docs/a.md"], { base: sha(0x901) }),
      ],
      delta: { [sha(0x901)]: ["docs/a.md"] },
      since: { [MAIN]: [] },
    };
    const t = setup(world);
    await runTick(t.deps);
    assert.deepEqual(t.writes, []);
    assert.deepEqual(t.landerWrites, []);
  });

  test("tick: resets a success that main has outrun, even on a PR no longer ready", async () => {
    const world: World = {
      main: sha(0x3000),
      prs: [
        // not ready (a required check is red) but still holds a success
        pr(1, ["docs/a.md"], {
          ready: false,
          train: { result: "SUCCESS", checkedMain: MAIN, group: [1, 2] },
        }),
      ],
      delta: {},
      since: { [MAIN]: [2, 9] }, // 2 is its own group; 9 is not
    };
    const t = setup(world);
    await runTick(t.deps);
    assert.equal(t.writes.length, 1);
    assert.equal(form(t.writes[0] ?? [], "status"), "in_progress");
    assert.equal(form(t.writes[0] ?? [], "conclusion"), undefined);
  });

  test("tick: skips a PR that failed against this main", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          train: {
            result: "FAILURE",
            checkedMain: MAIN,
            group: [1],
            attempt: 2,
          },
        }),
      ],
      delta: {},
      since: {},
    };
    const t = setup(world);
    await runTick(t.deps);
    assert.deepEqual(t.checks, []);
    assert.deepEqual(t.writes, []);
    assert.deepEqual(t.landerWrites, []);
  });

  test("tick: a ready PR with no tested base is updated, never grouped", async () => {
    const world: World = {
      main: MAIN,
      // docs-only, so even an everything-delta would not make it interact
      prs: [pr(1, ["docs/a.md"], { base: undefined })],
      delta: {},
      since: {},
    };
    const t = setup(world);
    await runTick(t.deps);
    assert.deepEqual(t.checks, []);
    assert.deepEqual(t.writes, []);
    assert.deepEqual(
      t.landerWrites.map((w) => [
        w.join(" ").match(/pulls\/(\d+)/)?.[1],
        form(w, "expected_head_sha"),
      ]),
      [["1", sha(1)]],
    );
    assert.ok(t.logs.some((l) => l.includes("#1: no tested base")));
  });

  test("tick: a PR with no tested base waits while a group is in flight", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          train: { result: "SUCCESS", checkedMain: MAIN, group: [1] },
        }),
        pr(2, ["docs/b.md"], { base: undefined }),
      ],
      delta: {},
      since: { [MAIN]: [] },
    };
    const t = setup(world);
    await runTick(t.deps);
    assert.deepEqual(t.landerWrites, []);
  });

  test("tick: a first failure is checked once more; a second one is final", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          train: {
            result: "FAILURE",
            checkedMain: MAIN,
            group: [1],
            attempt: 1,
          },
        }),
      ],
      delta: {},
      since: {},
    };
    const t = setup(world, async (_m, heads) => heads.length === 0);
    await runTick(t.deps);
    assert.deepEqual(t.checks, [
      [MAIN, [sha(1)]], // retried alone
      [MAIN, []], // and main is checked before the PR is blamed
    ]);
    assert.equal(t.writes.length, 1);
    assert.equal(form(t.writes[0] ?? [], "conclusion"), "failure");
    assert.deepEqual(
      JSON.parse(form(t.writes[0] ?? [], "output[text]") ?? ""),
      {
        checkedMain: MAIN,
        group: [1],
        attempt: 2,
      },
    );
    // a failure with no count (an older tick's) counts as not retried yet
    const legacy = structuredClone(world);
    const train = legacy.prs[0]?.train;
    if (train) delete train.attempt;
    const l = setup(legacy, async (_m, heads) => heads.length === 0);
    await runTick(l.deps);
    assert.equal(l.checks.length, 2);
  });

  test("tick: a failure on an older main restarts the count at 1", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          train: {
            result: "FAILURE",
            checkedMain: sha(0x999),
            group: [1],
            attempt: 2,
          },
        }),
      ],
      delta: {},
      since: {},
    };
    const t = setup(world, async (_m, heads) => heads.length === 0);
    await runTick(t.deps);
    assert.deepEqual(
      JSON.parse(form(t.writes[0] ?? [], "output[text]") ?? ""),
      {
        checkedMain: MAIN,
        group: [1],
        attempt: 1,
      },
    );
  });

  test("tick: a holder not merged 15 minutes after its success fails loudly", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          train: { result: "SUCCESS", checkedMain: MAIN, group: [1] },
        }),
        pr(2, ["docs/b.md"]),
      ],
      delta: {},
      since: { [MAIN]: [] },
    };
    // the success was posted at 10:01; 15 minutes exactly is still waiting
    const early = setup(world);
    early.deps.now = () => new Date("2026-12-01T10:16:00Z");
    await planPhase(early.deps);
    assert.deepEqual(early.writes, []);
    // a minute later it has stalled
    const late = setup(world);
    late.deps.now = () => new Date("2026-12-01T10:16:01Z");
    await assert.rejects(planPhase(late.deps), /#1/);
    assert.equal(late.writes.length, 1);
    const w = late.writes[0] ?? [];
    assert.equal(form(w, "head_sha"), sha(1));
    assert.equal(form(w, "conclusion"), "failure");
    assert.match(
      form(w, "output[summary]") ?? "",
      /^GitHub did not merge this within 15 minutes of merge-train passing\. Check that REQUIRED_CHECKS in merge-train\.yml matches branch protection and that no other rule \(reviews\) blocks it\./,
    );
    // final: a stall is not retried on the same main
    assert.deepEqual(JSON.parse(form(w, "output[text]") ?? ""), {
      checkedMain: MAIN,
      group: [1],
      attempt: 2,
    });
  });

  test("tick: a dry run logs the stall and posts nothing, but still fails", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          train: { result: "SUCCESS", checkedMain: MAIN, group: [1] },
        }),
      ],
      delta: {},
      since: { [MAIN]: [] },
    };
    const t = setup(world);
    t.deps.dryRun = true;
    t.deps.now = () => new Date("2026-12-01T11:00:00Z");
    await assert.rejects(planPhase(t.deps), /#1/);
    assert.deepEqual(t.writes, []);
    assert.ok(t.logs.some((l) => l.startsWith("would post failure on #1")));
  });

  test("tick: the plan phase reads the open PR list once", async () => {
    const t = setup({
      main: MAIN,
      prs: [pr(1, ["docs/a.md"]), pr(2, ["docs/b.md"])],
      delta: {},
      since: {},
    });
    await planPhase(t.deps);
    assert.equal(t.graphqlReads.length, 1);
  });

  test("tick: without a lander token it logs and skips updates", async () => {
    const world: World = {
      main: MAIN,
      prs: [pr(1, ["docs/a.md"], { base: sha(0x901) })],
      delta: { [sha(0x901)]: ["docs/a.md"] },
      since: {},
    };
    const t = setup(world);
    t.deps.lander = undefined;
    await runTick(t.deps);
    assert.ok(t.logs.some((l) => l.includes("no LANDER_TOKEN")));
  });
  test("tick: a holder waiting to merge blocks any new group", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          train: { result: "SUCCESS", checkedMain: MAIN, group: [1] },
        }),
        pr(2, ["docs/b.md"]),
      ],
      delta: {},
      since: { [MAIN]: [] },
    };
    const t = setup(world);
    await runTick(t.deps);
    assert.deepEqual(t.checks, []);
    assert.deepEqual(t.writes, []);
    assert.ok(t.logs.some((l) => l.includes("waiting for #1")));
  });

  test("tick: a holder that is not ready is reset even if main did not move", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          ready: false,
          train: { result: "SUCCESS", checkedMain: MAIN, group: [1] },
        }),
        pr(2, ["docs/b.md"]),
      ],
      delta: {},
      since: { [MAIN]: [] },
    };
    const t = setup(world);
    await runTick(t.deps);
    const reset = t.writes.find((w) => form(w, "head_sha") === sha(1));
    assert.equal(form(reset ?? [], "status"), "in_progress");
    // the reset holder no longer blocks: PR 2 is checked and lands
    assert.deepEqual(t.checks, [[MAIN, [sha(2)]]]);
    assert.equal(
      form(
        t.writes.find((w) => form(w, "head_sha") === sha(2)) ?? [],
        "conclusion",
      ),
      "success",
    );
  });
});

describe("a red group", () => {
  const threePrs = (): World => ({
    main: MAIN,
    prs: [pr(1, ["docs/a.md"]), pr(2, ["docs/b.md"]), pr(3, ["docs/c.md"])],
    delta: {},
    since: {},
  });

  test("tick: a red group checks main alone before bisecting", async () => {
    const t = setup(threePrs(), async (_m, heads) => !heads.includes(sha(2)));
    await runTick(t.deps);
    // all three (red), main alone (green), then the bisect without repeating the group
    assert.deepEqual(t.checks, [
      [MAIN, [sha(1), sha(2), sha(3)]],
      [MAIN, []],
      [MAIN, [sha(1), sha(2)]],
      [MAIN, [sha(1)]], // the older green half lands; PR 2 is found next tick
    ]);
  });

  test("tick: a lone PR that fails is blamed only after main alone passes", async () => {
    const world = threePrs();
    world.prs = [pr(1, ["docs/a.md"])];
    const t = setup(world, async (_m, heads) => heads.length === 0);
    await runTick(t.deps);
    assert.deepEqual(t.checks, [
      [MAIN, [sha(1)]],
      [MAIN, []],
    ]);
    const post = t.writes.find((w) => form(w, "head_sha") === sha(1));
    assert.equal(form(post ?? [], "conclusion"), "failure");
  });

  test("tick: a lone PR that fails on a red main is not blamed and its retry is kept", async () => {
    const world = threePrs();
    world.prs = [pr(1, ["docs/a.md"])];
    const t = setup(world, async () => false);
    const plan = await planPhase(t.deps);
    const result = await checkPhase(plan, t.deps.check);
    assert.deepEqual(result, {
      mainHead: MAIN,
      land: [],
      fail: [],
      mainRed: true,
    });
    await assert.rejects(postPhase(t.deps, plan, result), /main is red/);
    assert.deepEqual(t.writes, []);
  });

  test("tick: when main alone is red nothing is blamed, landed or posted, and post fails", async () => {
    const t = setup(threePrs(), async () => false);
    const plan = await planPhase(t.deps);
    const result = await checkPhase(plan, t.deps.check);
    assert.deepEqual(result, {
      mainHead: MAIN,
      land: [],
      fail: [],
      mainRed: true,
    });
    assert.equal(t.checks.length, 2); // the group, then main alone
    // the result survives the trip through JSON
    const parsed = parseResult(JSON.stringify(result), plan);
    assert.equal(parsed.mainRed, true);
    await assert.rejects(postPhase(t.deps, plan, parsed), /main is red/);
    assert.deepEqual(t.writes, []);
    t.deps.dryRun = true;
    await assert.rejects(postPhase(t.deps, plan, parsed), /main is red/);
  });
});

describe("verdictFor", () => {
  test("verdictFor: 0 is green, 1 is red, anything else throws", () => {
    assert.equal(verdictFor(0), true);
    assert.equal(verdictFor(1), false);
    for (const code of [2, 3, 127, null])
      assert.throws(() => verdictFor(code), /did not finish/);
  });
});

describe("phases", () => {
  const twoPrs = (): World => ({
    main: MAIN,
    prs: [pr(1, ["docs/a.md"]), pr(2, ["docs/b.md"])],
    delta: {},
    since: {},
  });

  test("phase split: plan writes nothing, check needs no GitHub, post lands what the result says", async () => {
    const world = twoPrs();
    const t = setup(world);
    const plan = parsePlan(JSON.stringify(await planPhase(t.deps)));
    assert.deepEqual(plan, {
      mainHead: MAIN,
      group: [
        { number: 1, headSha: sha(1) },
        { number: 2, headSha: sha(2) },
      ],
    });
    assert.deepEqual(t.writes, []);
    assert.deepEqual(t.landerWrites, []);
    // the check phase takes no gh at all: only the plan and a checker
    const result = parseResult(
      JSON.stringify(await checkPhase(plan, t.deps.check)),
      plan,
    );
    assert.deepEqual(result, { mainHead: MAIN, land: [1, 2], fail: [] });
    await postPhase(t.deps, plan, result);
    assert.deepEqual(
      t.writes.map((w) => form(w, "conclusion")),
      ["success", "success"],
    );
  });

  test("phase split: an empty plan checks nothing and posting it posts nothing", async () => {
    const world = twoPrs();
    world.prs = [];
    const t = setup(world);
    const plan = await planPhase(t.deps);
    assert.deepEqual(plan, { mainHead: MAIN, group: [] });
    const result = await checkPhase(plan, t.deps.check);
    assert.deepEqual(result, { mainHead: MAIN, land: [], fail: [] });
    assert.deepEqual(t.checks, []);
    await postPhase(t.deps, plan, result);
    assert.deepEqual(t.writes, []);
  });

  test("phase split: the plan phase holds the updates, a dry run does none", async () => {
    const world: World = {
      main: MAIN,
      prs: [pr(1, ["docs/a.md"], { base: sha(0x901) })],
      delta: { [sha(0x901)]: ["docs/a.md"] },
      since: {},
    };
    const live = setup(world);
    assert.deepEqual((await planPhase(live.deps)).group, []);
    assert.equal(live.landerWrites.length, 1);
    const dry = setup(world);
    dry.deps.dryRun = true;
    await planPhase(dry.deps);
    assert.deepEqual(dry.landerWrites, []);
    assert.deepEqual(dry.writes, []);
  });

  test("phase split: a dry run post posts nothing", async () => {
    const t = setup(twoPrs());
    const plan = await planPhase(t.deps);
    t.deps.dryRun = true;
    await postPhase(t.deps, plan, await checkPhase(plan, async () => true));
    assert.deepEqual(t.writes, []);
    assert.ok(t.logs.some((l) => l.startsWith("would post success on #1")));
  });

  test("phase split: post checks the heads against the plan, not the result", async () => {
    const world = twoPrs();
    const t = setup(world);
    const plan = await planPhase(t.deps);
    const p = world.prs[1];
    if (p) p.head = sha(0x102);
    await postPhase(t.deps, plan, { mainHead: MAIN, land: [1, 2], fail: [] });
    assert.deepEqual(t.writes, []); // 2 moved: nothing for the set
  });
});

describe("releasing a group", () => {
  const two = (): World => ({
    main: MAIN,
    prs: [pr(1, ["docs/a.md"]), pr(2, ["docs/b.md"])],
    delta: {},
    since: {},
  });
  const heads = (): Plan => ({
    mainHead: MAIN,
    group: [
      { number: 1, headSha: sha(1) },
      { number: 2, headSha: sha(2) },
    ],
  });

  test("tick: a PR that stops being ready while failures post gets no success", async () => {
    const world = two();
    const t = setup(world);
    const inner = t.deps.gh;
    t.deps.gh = async (args) => {
      const out = await inner(args);
      // PR 2 loses readiness while PR 1's failure is being posted
      if (args.includes("POST") && args.includes(`head_sha=${sha(1)}`)) {
        const second = world.prs[1];
        if (second) second.ready = false;
      }
      return out;
    };
    await postPhase(t.deps, heads(), {
      mainHead: MAIN,
      land: [2],
      fail: [1],
    });
    assert.deepEqual(
      t.writes.map((w) => [form(w, "head_sha"), form(w, "conclusion")]),
      [[sha(1), "failure"]],
    );
  });

  test("tick: a success that cannot be posted for every PR is taken back from the others", async () => {
    const world = two();
    const t = setup(world);
    const inner = t.deps.gh;
    t.deps.gh = async (args) => {
      if (args.includes("POST") && args.includes(`head_sha=${sha(2)}`))
        throw new Error("boom");
      return inner(args);
    };
    await assert.rejects(
      postPhase(t.deps, heads(), { mainHead: MAIN, land: [1, 2], fail: [] }),
      /boom/,
    );
    // PR 1 had its success; with PR 2's missing it goes back to pending
    assert.deepEqual(
      t.writes.map((w) => [form(w, "head_sha"), form(w, "status")]),
      [
        [sha(1), "completed"],
        [sha(1), "in_progress"],
      ],
    );
  });

  test("tick: a success whose group was only partly released is reset", async () => {
    const world = two();
    const meta: NonNullable<World["prs"][number]["train"]> = {
      result: "SUCCESS",
      checkedMain: MAIN,
      group: [1, 2],
    };
    // PR 1 holds the success for [1, 2]; PR 2 never got its own
    world.prs[0] = pr(1, ["docs/a.md"], { train: meta });
    world.since[MAIN] = [];
    const t = setup(world);
    await runTick(t.deps);
    const reset = t.writes.find((w) => form(w, "head_sha") === sha(1));
    assert.equal(form(reset ?? [], "status"), "in_progress");
    assert.ok(!t.logs.some((l) => l.includes("waiting for")));
  });

  test("tick: a success is reset when its other member closed without merging", async () => {
    const world = two();
    world.prs = [
      pr(1, ["docs/a.md"], {
        train: { result: "SUCCESS", checkedMain: MAIN, group: [1, 9] },
      }),
    ];
    world.since[MAIN] = []; // PR 9 is gone, but main shows no merge of it
    const t = setup(world);
    await runTick(t.deps);
    const reset = t.writes.find((w) => form(w, "head_sha") === sha(1));
    assert.equal(form(reset ?? [], "status"), "in_progress");
  });

  test("tick: a success is reset with its group member that is no longer ready", async () => {
    const world = two();
    const group = {
      result: "SUCCESS",
      checkedMain: MAIN,
      group: [1, 2],
    } as const;
    world.prs = [
      pr(1, ["docs/a.md"], { train: { ...group, group: [1, 2] } }),
      pr(2, ["docs/b.md"], {
        ready: false,
        train: { ...group, group: [1, 2] },
      }),
    ];
    world.since[MAIN] = [];
    const t = setup(world);
    await runTick(t.deps);
    const reset = (n: number) =>
      t.writes.some(
        (w) =>
          form(w, "head_sha") === sha(n) && form(w, "status") === "in_progress",
      );
    assert.ok(reset(1) && reset(2));
  });

  test("tick: a released group still waits when its other member already merged", async () => {
    const world = two();
    world.prs = [
      pr(1, ["docs/a.md"], {
        train: { result: "SUCCESS", checkedMain: MAIN, group: [1, 9] },
      }),
    ];
    world.since[MAIN] = [9];
    const t = setup(world);
    await runTick(t.deps);
    assert.ok(t.logs.some((l) => l.includes("waiting for #1")));
    assert.deepEqual(t.writes, []);
  });
});

describe("plan and result guards", () => {
  const plan: Plan = {
    mainHead: MAIN,
    group: [
      { number: 1, headSha: sha(1) },
      { number: 2, headSha: sha(2) },
    ],
  };
  const result = (over: object) =>
    JSON.stringify({ mainHead: MAIN, land: [], fail: [], ...over });

  test("parsePlan: accepts what planPhase writes, rejects anything malformed", () => {
    assert.deepEqual(parsePlan(JSON.stringify(plan)), plan);
    for (const bad of [
      "{nope",
      "null",
      "[]",
      JSON.stringify({ ...plan, mainHead: "main" }),
      JSON.stringify({ ...plan, group: "x" }),
      JSON.stringify({ ...plan, group: [{ number: 1.5, headSha: sha(1) }] }),
      JSON.stringify({ ...plan, group: [{ number: 1, headSha: "abc" }] }),
      JSON.stringify({
        ...plan,
        group: [plan.group[0], plan.group[0]],
      }),
    ])
      assert.throws(() => parsePlan(bad), /tick:/, bad);
  });

  test("parseResult: accepts subsets of the plan's group", () => {
    assert.deepEqual(parseResult(result({ land: [2], fail: [1] }), plan), {
      mainHead: MAIN,
      land: [2],
      fail: [1],
    });
    assert.deepEqual(parseResult(result({}), plan).land, []);
  });

  test("parseResult: a result naming a PR not in the plan is rejected", () => {
    assert.throws(
      () => parseResult(result({ land: [1, 99] }), plan),
      /not in the plan/,
    );
    assert.throws(
      () => parseResult(result({ fail: [99] }), plan),
      /not in the plan/,
    );
  });

  test("parseResult: mainRed must be true, with nothing landed or failed", () => {
    assert.equal(parseResult(result({ mainRed: true }), plan).mainRed, true);
    assert.equal(parseResult(result({}), plan).mainRed, undefined);
    for (const over of [
      { mainRed: "yes" },
      { mainRed: true, land: [1] },
      { mainRed: true, fail: [1] },
    ])
      assert.throws(() => parseResult(result(over), plan), /tick:/);
  });

  test("parseResult: rejects another main, duplicates and malformed values", () => {
    for (const text of [
      "{nope",
      "null",
      result({ mainHead: sha(0x2000) }),
      result({ land: [1, 1] }),
      result({ land: [1], fail: [1] }),
      result({ land: ["1"] }),
      result({ land: "1" }),
      result({ fail: [0] }),
      JSON.stringify({ mainHead: MAIN, land: [] }),
    ])
      assert.throws(() => parseResult(text, plan), /tick:/, text);
  });
});
