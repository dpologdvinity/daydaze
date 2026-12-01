// Tests for the merge train tick (tick.ts) against a fake GitHub: a small
// world of pull requests that answers each `gh` call the adapter makes, and a
// fake group check. Files are docs paths so footprints depend only on the
// names (no browser test map needed).

import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import type { Gh } from "./github.ts";
import { runTick, verdictFor, type TickDeps } from "./tick.ts";

const REPO = "dpologdvinity/daydaze";
const sha = (n: number): string => n.toString(16).padStart(40, "0");

interface World {
  main: string;
  prs: Array<{
    number: number;
    head: string;
    base: string | undefined;
    files: string[];
    /** The train's check on the head, if any. */
    train?: {
      result: "SUCCESS" | "FAILURE";
      checkedMain: string;
      group: number[];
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
  const gh: Gh = async (args) => {
    const line = args.join(" ");
    if (world.breakOn !== undefined && line.includes(world.breakOn))
      throw new Error("boom");
    if (args.includes("POST") || args.includes("PUT")) {
      writes.push([...args]);
      return "{}";
    }
    if (/repos\/[^/]+\/[^/]+\/commits\/main$/.test(line))
      return JSON.stringify({ sha: world.main });
    if (args[1] === "graphql") {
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
              }),
            ),
          );
        return {
          number: p.number,
          isDraft: false,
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
      return JSON.stringify([
        {
          files: (world.delta[m[1] ?? ""] ?? []).map((filename) => ({
            filename,
          })),
        },
      ]);
    m = /pulls\/(\d+)\/files$/.exec(line);
    if (m) {
      const pr = world.prs.find((p) => p.number === Number(m?.[1]));
      return JSON.stringify([
        (pr?.files ?? []).map((filename) => ({ filename, status: "modified" })),
      ]);
    }
    throw new Error(`unexpected gh call: ${line}`);
  };
  return { gh, writes };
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
  const { gh, writes } = fakeGh(world);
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
    map: [],
    specImports: new Set(),
    dryRun: false,
    log: (l) => logs.push(l),
  };
  return { deps, writes, landerWrites: lander.writes, logs, checks };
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

  test("tick: skips a PR that failed against this main, and one with no tested base", async () => {
    const world: World = {
      main: MAIN,
      prs: [
        pr(1, ["docs/a.md"], {
          train: { result: "FAILURE", checkedMain: MAIN, group: [1] },
        }),
        pr(2, ["docs/b.md"], { base: undefined }),
      ],
      delta: {},
      since: {},
    };
    const t = setup(world);
    await runTick(t.deps);
    assert.deepEqual(t.checks, []);
    assert.deepEqual(t.writes, []);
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

describe("verdictFor", () => {
  test("verdictFor: 0 is green, 1 is red, anything else throws", () => {
    assert.equal(verdictFor(0), true);
    assert.equal(verdictFor(1), false);
    for (const code of [2, 3, 127, null])
      assert.throws(() => verdictFor(code), /did not finish/);
  });
});
