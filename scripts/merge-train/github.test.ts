// Tests for the merge train's GitHub adapter (github.ts), run against JSON
// fixtures shaped like the real GraphQL and REST responses (./fixtures). The
// fake `gh` answers by endpoint and records every call.

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import {
  changedFiles,
  mainHead,
  mainSince,
  openPrNodes,
  postTrainCheck,
  prFiles,
  readyPrs,
  testedBase,
  trainHolders,
  updateBranch,
  type Gh,
} from "./github.ts";

const REPO = "dpologdvinity/daydaze";
const fixture = (name: string): string =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const sha = (n: number): string => n.toString(16).padStart(40, "0");

let saved: string | undefined;
beforeEach(() => {
  saved = process.env.GH_REPO;
  process.env.GH_REPO = REPO;
});
afterEach(() => {
  if (saved === undefined) delete process.env.GH_REPO;
  else process.env.GH_REPO = saved;
});

/** A fake gh: the first route whose pattern matches the joined args answers. */
function fake(routes: Array<[RegExp, string | (() => string)]>) {
  const calls: string[][] = [];
  const gh: Gh = async (args) => {
    calls.push([...args]);
    const line = args.join(" ");
    for (const [pattern, answer] of routes)
      if (pattern.test(line))
        return typeof answer === "string" ? answer : answer();
    throw new Error(`unexpected gh call: ${line}`);
  };
  return { gh, calls };
}

/** The required contexts the workflow passes (merge-train itself is left out
 * by the caller, and dropped again by readyPrs if it is passed). */
const REQUIRED = ["setup", "lint", "browser (1)", "screenshot-review"];
const graphql = (body: string): Array<[RegExp, string]> => [
  [/api graphql/, body],
];
const readyRoutes: Array<[RegExp, string]> = [
  // PR 112's rollup is cut off, so trainHolders asks the checks API; none there
  [/check-runs\?check_name=merge-train/, '{"check_runs":[]}'],
  ...graphql(fixture("ready-prs.json")),
];

describe("readyPrs", () => {
  test("readyPrs: filters drafts, conflicts, open threads and red checks", async () => {
    const { gh } = fake(readyRoutes);
    const ready = await readyPrs(gh, REQUIRED);
    // 102 draft, 103 conflict, 104 open thread, 105 red browser, 107 no
    // auto-merge, 109 missing required "setup": all out. 114 (SKIPPED) and
    // 115 (NEUTRAL) required checks count as passing, as branch protection
    // does. 111 (more threads than fetched), 112 (more contexts than fetched),
    // 113 (required check still running), 116 (rollup of another commit): out.
    assert.deepEqual(
      ready.map((p) => p.number),
      [101, 106, 108, 110, 114, 115],
    );
    const first = ready[0];
    assert.equal(first?.headSha, sha(101));
    assert.equal(first?.headRef, "feat/pr-101");
    // a newer green lint run replaced the older red one; the latest finish wins
    assert.equal(first?.readyAt, "2026-12-01T10:00:00Z");
    assert.equal(first?.trainCheck, undefined);
  });

  test("readyPrs: readyAt counts commit statuses too", async () => {
    const { gh } = fake(readyRoutes);
    const pr = (await readyPrs(gh, REQUIRED)).find((p) => p.number === 110);
    assert.equal(pr?.readyAt, "2026-12-01T10:45:00Z");
  });

  test("readyPrs: reads the merge-train check back from output.text", async () => {
    const { gh } = fake(readyRoutes);
    const ready = await readyPrs(gh, REQUIRED);
    assert.deepEqual(ready.find((p) => p.number === 106)?.trainCheck, {
      conclusion: "success",
      checkedMain: sha(9000),
      group: [106, 110],
    });
    assert.equal(
      ready.find((p) => p.number === 108)?.trainCheck?.conclusion,
      "pending",
    );
  });

  test("readyPrs: reads the retry count of a failure back, and only 1 or 2", async () => {
    const withAttempt = (attempt: string): string =>
      fixture("ready-prs.json").replace(
        '\\"group\\": [106, 110]}"',
        `\\"group\\": [106, 110], \\"attempt\\": ${attempt}}"`,
      );
    for (const [text, want] of [
      ["2", 2],
      ["1", 1],
      ["7", undefined],
      ['\\"x\\"', undefined],
    ] as const) {
      const ready = await readyPrs(
        fake(graphql(withAttempt(text))).gh,
        REQUIRED,
      );
      assert.equal(
        ready.find((p) => p.number === 106)?.trainCheck?.attempt,
        want,
        text,
      );
    }
  });

  test("readyPrs: an unreadable merge-train meta means no train check", async () => {
    const text = fixture("ready-prs.json").replaceAll(
      "checkedMain",
      "checkedMainX",
    );
    const { gh } = fake([[/api graphql/, text]]);
    const ready = await readyPrs(gh, REQUIRED);
    // still ready: only its train metadata is dropped
    assert.ok(ready.some((p) => p.number === 106));
    assert.equal(ready.find((p) => p.number === 106)?.trainCheck, undefined);
  });

  test("a train check whose group does not name the PR is not its own (a shared head)", async () => {
    // GitHub attaches a check run to a commit, so PR 106 can read the success
    // that was posted for another PR's group
    const text = fixture("ready-prs.json").replace(
      '\\"group\\": [106, 110]',
      '\\"group\\": [41, 42]',
    );
    assert.notEqual(text, fixture("ready-prs.json"));
    const { gh } = fake([...readyRoutes.slice(0, 1), ...graphql(text)]);
    const ready = await readyPrs(gh, REQUIRED);
    assert.ok(ready.some((p) => p.number === 106));
    assert.equal(ready.find((p) => p.number === 106)?.trainCheck, undefined);
    assert.ok(!(await trainHolders(gh)).some((h) => h.number === 106));
  });

  test("readyPrs: a fork PR with everything green is not ready, and holds nothing", async () => {
    // 117 is a copy of 106 (green, holds a merge-train success) from a fork
    const { gh } = fake(readyRoutes);
    assert.ok(!(await readyPrs(gh, REQUIRED)).some((p) => p.number === 117));
    assert.ok(!(await trainHolders(gh)).some((h) => h.number === 117));
  });

  test("readyPrs and trainHolders: a missing isCrossRepository throws", async () => {
    const text = fixture("ready-prs.json").replace(
      /,\s*"isCrossRepository": false/,
      "",
    );
    const { gh } = fake(graphql(text));
    await assert.rejects(readyPrs(gh, REQUIRED), /isCrossRepository/);
    await assert.rejects(trainHolders(gh), /isCrossRepository/);
  });

  test("readyPrs: rejects malformed JSON", async () => {
    for (const body of [
      "{not json",
      "[]",
      '{"data":{"repository":null}}',
      '{"errors":[{}]}',
    ]) {
      const { gh } = fake([[/api graphql/, body]]);
      await assert.rejects(readyPrs(gh, REQUIRED), /github:/, body);
    }
    // no required checks given: nothing could be judged ready
    await assert.rejects(readyPrs(fake(readyRoutes).gh, []), /required/);
    await assert.rejects(
      readyPrs(fake(readyRoutes).gh, ["merge-train"]),
      /required/,
    );
  });

  test("readyPrs: a missing autoMergeRequest field throws, never counts as ready", async () => {
    const text = fixture("ready-prs.json").replace(
      /"autoMergeRequest": \{[^}]*\},\s*/,
      "",
    );
    await assert.rejects(
      readyPrs(fake(graphql(text)).gh, REQUIRED),
      /autoMergeRequest/,
    );
  });

  test("readyPrs: a head commit without an oid throws", async () => {
    const text = fixture("ready-prs.json").replace(
      /,\s*"oid": "[0-9a-f]+"/,
      "",
    );
    await assert.rejects(readyPrs(fake(graphql(text)).gh, REQUIRED), /oid/);
  });

  test("readyPrs: a running check beats a finished one of the same name, whatever the clock says", async () => {
    const run = (status: string, conclusion: string | null, at: string) => ({
      __typename: "CheckRun",
      name: "lint",
      status,
      conclusion,
      startedAt: at,
      completedAt: status === "COMPLETED" ? at : null,
      text: null,
    });
    const body = (nodes: object[]) =>
      JSON.stringify({
        data: {
          repository: {
            pullRequests: {
              pageInfo: { hasNextPage: false, endCursor: null },
              nodes: [
                {
                  number: 1,
                  isDraft: false,
                  isCrossRepository: false,
                  autoMergeRequest: { enabledAt: "2026-12-01T09:00:00Z" },
                  mergeable: "MERGEABLE",
                  headRefOid: sha(1),
                  headRefName: "feat/one",
                  reviewThreads: {
                    pageInfo: { hasNextPage: false },
                    nodes: [],
                  },
                  commits: {
                    nodes: [
                      {
                        commit: {
                          oid: sha(1),
                          statusCheckRollup: {
                            contexts: {
                              pageInfo: { hasNextPage: false },
                              nodes,
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        },
      });
    const ready = async (nodes: object[]) =>
      (await readyPrs(fake(graphql(body(nodes))).gh, ["lint"])).length;
    const done = run("COMPLETED", "SUCCESS", "2026-12-01T10:00:00Z");
    const running = run("IN_PROGRESS", null, "2026-12-01T09:30:00Z");
    assert.equal(await ready([done, running]), 0);
    // the same answer in either order of the response
    assert.equal(await ready([running, done]), 0);
    assert.equal(await ready([done]), 1);
  });

  test("the merge-train check is the newest run, running or not, in either response order", async () => {
    const meta = JSON.stringify({ checkedMain: sha(9), group: [1] });
    const train = (status: string, conclusion: string | null, at: string) => ({
      __typename: "CheckRun",
      name: "merge-train",
      status,
      conclusion,
      startedAt: at,
      completedAt: status === "COMPLETED" ? at : null,
      text: meta,
    });
    const lint = {
      __typename: "CheckRun",
      name: "lint",
      status: "COMPLETED",
      conclusion: "SUCCESS",
      startedAt: "2026-12-01T09:00:00Z",
      completedAt: "2026-12-01T09:01:00Z",
      text: null,
    };
    const body = (nodes: object[]) =>
      JSON.stringify({
        data: {
          repository: {
            pullRequests: {
              pageInfo: { hasNextPage: false, endCursor: null },
              nodes: [
                {
                  number: 1,
                  isDraft: false,
                  isCrossRepository: false,
                  autoMergeRequest: { enabledAt: "2026-12-01T09:00:00Z" },
                  mergeable: "MERGEABLE",
                  headRefOid: sha(1),
                  headRefName: "feat/one",
                  reviewThreads: {
                    pageInfo: { hasNextPage: false },
                    nodes: [],
                  },
                  commits: {
                    nodes: [
                      {
                        commit: {
                          oid: sha(1),
                          statusCheckRollup: {
                            contexts: {
                              pageInfo: { hasNextPage: false },
                              nodes: [lint, ...nodes],
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        },
      });
    const pending = train("IN_PROGRESS", null, "2026-12-01T10:00:00Z");
    const success = train("COMPLETED", "SUCCESS", "2026-12-01T10:05:00Z");
    const olderSuccess = train("COMPLETED", "SUCCESS", "2026-12-01T09:50:00Z");
    const read = async (nodes: object[]) => {
      const gh = fake(graphql(body(nodes))).gh;
      return {
        holders: (await trainHolders(gh)).map((h) => h.number),
        conclusion: (await readyPrs(gh, ["lint"]))[0]?.trainCheck?.conclusion,
      };
    };
    // a reset (pending) and then a success: the success is the check
    for (const order of [
      [pending, success],
      [success, pending],
    ])
      assert.deepEqual(await read(order), {
        holders: [1],
        conclusion: "success",
      });
    // the same second: the reset wins, whatever the order of the response
    const sameSecond = train("IN_PROGRESS", null, "2026-12-01T10:05:00Z");
    for (const order of [
      [success, sameSecond],
      [sameSecond, success],
    ])
      assert.deepEqual(await read(order), {
        holders: [],
        conclusion: "pending",
      });
    // a success and then a reset: the pending one is the check
    for (const order of [
      [olderSuccess, pending],
      [pending, olderSuccess],
    ])
      assert.deepEqual(await read(order), {
        holders: [],
        conclusion: "pending",
      });
  });

  test("openPrNodes: a missing or non-boolean hasNextPage is rejected, not the last page", async () => {
    for (const flag of ['"hasNextPage": "no",', ""]) {
      const text = fixture("ready-prs.json").replace(
        /"hasNextPage": false,/,
        flag,
      );
      assert.notEqual(text, fixture("ready-prs.json"));
      await assert.rejects(trainHolders(fake(graphql(text)).gh), /github:/);
    }
  });

  test("readyPrs: follows the cursor to the next page", async () => {
    const cursor = "Y3Vyc29yOnYyOm5leHQgcGFnZQ==";
    const first = fixture("ready-prs.json").replace(
      /("hasNextPage": )false(,\s*"endCursor")/,
      "$1true$2",
    );
    let n = 0;
    const { gh, calls } = fake([
      [/api graphql/, () => (n++ === 0 ? first : fixture("ready-prs.json"))],
    ]);
    const ready = await readyPrs(gh, REQUIRED);
    assert.equal(ready.length, 12);
    assert.ok(calls.at(-1)?.includes(`after=${cursor}`));
  });

  test("readyPrs: needs GH_REPO", async () => {
    delete process.env.GH_REPO;
    await assert.rejects(readyPrs(fake(readyRoutes).gh, REQUIRED), /GH_REPO/);
  });
});

describe("changedFiles", () => {
  const files = (n: number) =>
    JSON.stringify({
      files: Array.from({ length: n }, (_, i) => ({ filename: `f${i}.ts` })),
    });

  test("changedFiles: a truncated compare means everything", async () => {
    const { gh } = fake([[/compare/, files(300)]]);
    assert.equal(await changedFiles(gh, sha(1), sha(2)), "everything");
  });

  test("changedFiles: reads the first compare page only, where GitHub lists the files", async () => {
    const { gh, calls } = fake([[/compare/, files(2)]]);
    await changedFiles(gh, sha(1), sha(2));
    assert.equal(calls.length, 1);
    assert.ok(!calls[0]?.includes("--paginate"));
  });

  test("changedFiles: lists the files under the cap", async () => {
    const { gh, calls } = fake([[/compare/, files(2)]]);
    assert.deepEqual(await changedFiles(gh, sha(1), sha(2)), [
      "f0.ts",
      "f1.ts",
    ]);
    assert.ok(
      calls[0]?.includes(`repos/${REPO}/compare/${sha(1)}...${sha(2)}`),
    );
  });

  test("changedFiles: rejects a malformed response and a bad sha", async () => {
    await assert.rejects(
      changedFiles(fake([[/compare/, '[{"files":[]}]']]).gh, sha(1), sha(2)),
      /github:/,
    );
    await assert.rejects(
      changedFiles(fake([[/compare/, '{"files":[{}]}']]).gh, sha(1), sha(2)),
      /github:/,
    );
    await assert.rejects(
      changedFiles(fake([]).gh, "main", sha(2)),
      /not a commit sha/,
    );
  });
});

describe("prFiles", () => {
  test("prFiles: lists files, renames both ways, and the added set", async () => {
    const { gh } = fake([[/pulls\/7\/files/, fixture("pr-files.json")]]);
    const { files, added } = await prFiles(gh, 7);
    assert.deepEqual(files, [
      "src/a.ts",
      "src/new.ts",
      "src/b.ts",
      "src/old.ts",
    ]);
    assert.deepEqual([...added], ["src/new.ts"]);
  });

  test("prFiles: marks the 3,000-file cap with a last *", async () => {
    const page = Array.from({ length: 3000 }, (_, i) => ({
      filename: `f${i}`,
      status: "modified",
    }));
    const { gh } = fake([[/pulls\/7\/files/, JSON.stringify([page])]]);
    assert.equal((await prFiles(gh, 7)).files.at(-1), "*");
  });
});

describe("mainSince", () => {
  test("mainSince: walks main's first parents: merges give PR numbers, other commits -1, branch commits are ignored", async () => {
    const { gh, calls } = fake([[/compare/, fixture("compare-commits.json")]]);
    // sha(20) and sha(21) are branch commits with "Merge pull request" messages
    // (not on the first-parent chain), sha(2) is a squash commit
    assert.deepEqual(await mainSince(gh, sha(5)), [41, -1, 42]);
    assert.ok(calls[0]?.includes(`repos/${REPO}/compare/${sha(5)}...main`));
  });

  test("mainSince: nothing new on main is an empty list", async () => {
    const same = JSON.stringify([
      { status: "identical", total_commits: 0, commits: [] },
    ]);
    assert.deepEqual(await mainSince(fake([[/compare/, same]]).gh, sha(5)), []);
  });

  test("mainSince: a cut-off commit list throws", async () => {
    const cut = JSON.stringify([
      { status: "ahead", total_commits: 400, commits: [] },
    ]);
    await assert.rejects(
      mainSince(fake([[/compare/, cut]]).gh, sha(5)),
      /cut off/,
    );
  });

  test("mainSince: a chain that never reaches sha throws", async () => {
    // main's history does not contain sha(6): the walk ends at sha(5)
    await assert.rejects(
      mainSince(
        fake([[/compare/, fixture("compare-commits.json")]]).gh,
        sha(6),
      ),
      /does not lead back/,
    );
  });
});

describe("testedBase", () => {
  /** Serves the runs list; `run download` writes that run's artifact. */
  const download = (byRun: Record<string, string>, runs: string): Gh => {
    const { gh } = fake([[/workflows\/playwright\.yml\/runs/, runs]]);
    return async (args) => {
      if (args[0] !== "run") return gh(args);
      const [, , id = "", , , , , , dir = ""] = args;
      const body = byRun[id];
      if (body === undefined)
        throw new Error("no valid artifacts found to download");
      writeFileSync(join(dir, "tested-base.json"), body);
      return "";
    };
  };

  test("testedBase: picks the artifact for the current head", async () => {
    // 4004 is a fork's run (untrusted); 4003 is the newest trusted run
    const gh = download(
      {
        "4004": JSON.stringify({ pr: 7, head: sha(7), base: "f".repeat(40) }),
        "4003": fixture("tested-base-4003.json"),
        "4002": fixture("tested-base-4002.json"),
        "4001": fixture("tested-base-4001.json"),
      },
      fixture("tests-runs.json"),
    );
    assert.equal(await testedBase(gh, 7, sha(7)), sha(5000));
  });

  test("testedBase: skips an artifact for another head or another PR, or a bad base", async () => {
    const gh = download(
      {
        "4003": fixture("tested-base-4002.json"), // head sha(6)
        "4002": JSON.stringify({ pr: 8, head: sha(7), base: sha(1) }),
        "4001": fixture("tested-base-4001.json"),
      },
      fixture("tests-runs.json"),
    );
    assert.equal(await testedBase(gh, 7, sha(7)), sha(4500));
    const badBase = download(
      { "4003": JSON.stringify({ pr: 7, head: sha(7), base: "main" }) },
      fixture("tests-runs.json"),
    );
    assert.equal(await testedBase(badBase, 7, sha(7)), undefined);
  });

  test("testedBase: a missing artifact is skipped, any other error propagates", async () => {
    const gh = download(
      { "4003": fixture("tested-base-4001.json").replace(sha(4500), "x") },
      fixture("tests-runs.json"),
    );
    assert.equal(await testedBase(gh, 7, sha(7)), undefined);
    const { gh: base } = fake([
      [/workflows\/playwright\.yml\/runs/, fixture("tests-runs.json")],
    ]);
    const flaky: Gh = async (args) => {
      if (args[0] !== "run") return base(args);
      throw new Error("HTTP 502: Bad Gateway");
    };
    await assert.rejects(testedBase(flaky, 7, sha(7)), /502/);
  });

  test("testedBase: gh's real no-artifact message skips to the next run", async () => {
    const { gh: base } = fake([
      [/workflows\/playwright\.yml\/runs/, fixture("tests-runs.json")],
    ]);
    // the exact text `gh run download -n <missing>` prints, as the newest run's error
    const gh: Gh = async (args) => {
      if (args[0] !== "run") return base(args);
      const [, , id = "", , , , , , dir = ""] = args;
      if (id !== "4001")
        throw new Error(
          "Command failed: gh run download\nno artifact matches any of the names or patterns provided",
        );
      writeFileSync(
        join(dir, "tested-base.json"),
        fixture("tested-base-4001.json"),
      );
      return "";
    };
    assert.equal(await testedBase(gh, 7, sha(7)), sha(4500));
  });

  test("testedBase: no trusted run means undefined", async () => {
    const none = JSON.stringify({ total_count: 0, workflow_runs: [] });
    assert.equal(await testedBase(download({}, none), 7, sha(7)), undefined);
  });
});

describe("writes", () => {
  test("postTrainCheck: completed run carries the meta as one JSON line", async () => {
    const { gh, calls } = fake([[/check-runs/, "{}"]]);
    await postTrainCheck(gh, sha(7), "success", "landing", {
      checkedMain: sha(9),
      group: [7, 8],
    });
    const args = calls[0] ?? [];
    assert.deepEqual(args.slice(0, 4), [
      "api",
      "-X",
      "POST",
      `repos/${REPO}/check-runs`,
    ]);
    assert.ok(args.includes("name=merge-train"));
    assert.ok(args.includes(`head_sha=${sha(7)}`));
    assert.ok(args.includes("status=completed"));
    assert.ok(args.includes("conclusion=success"));
    assert.ok(args.includes("output[summary]=landing"));
    assert.ok(
      args.includes(`output[text]={"checkedMain":"${sha(9)}","group":[7,8]}`),
    );
  });

  test("postTrainCheck: a retry count rides in the meta, and is left out when unset", async () => {
    const { gh, calls } = fake([[/check-runs/, "{}"]]);
    await postTrainCheck(gh, sha(7), "failure", "bad", {
      checkedMain: sha(9),
      group: [7],
      attempt: 2,
    });
    assert.ok(
      (calls[0] ?? []).includes(
        `output[text]={"checkedMain":"${sha(9)}","group":[7],"attempt":2}`,
      ),
    );
  });

  test("postTrainCheck: pending is in progress with no conclusion", async () => {
    const { gh, calls } = fake([[/check-runs/, "{}"]]);
    await postTrainCheck(gh, sha(7), "pending", "checking", {
      checkedMain: sha(9),
      group: [7],
    });
    const line = (calls[0] ?? []).join(" ");
    assert.match(line, /status=in_progress/);
    assert.doesNotMatch(line, /conclusion=/);
  });

  test("postTrainCheck: refuses a non-sha head", async () => {
    await assert.rejects(
      postTrainCheck(fake([]).gh, "main", "success", "x", {
        checkedMain: sha(9),
        group: [],
      }),
      /commit sha/,
    );
  });

  test("updateBranch: puts the expected head", async () => {
    const { gh, calls } = fake([[/update-branch/, "{}"]]);
    await updateBranch(gh, 7, sha(7));
    assert.deepEqual(calls[0], [
      "api",
      "-X",
      "PUT",
      `repos/${REPO}/pulls/7/update-branch`,
      "-f",
      `expected_head_sha=${sha(7)}`,
    ]);
  });

  test("updateBranch: a 422 with no new commits is up-to-date", async () => {
    const gh: Gh = async () => {
      throw new Error(
        "Command failed: gh api\ngh: There are no new commits on the base branch. (HTTP 422)",
      );
    };
    assert.equal(await updateBranch(gh, 7, sha(7)), "up-to-date");
    assert.equal(
      await updateBranch(fake([[/update-branch/, "{}"]]).gh, 7, sha(7)),
      "updated",
    );
  });

  test("updateBranch: any other error still throws", async () => {
    const other: Gh = async () => {
      throw new Error("gh: expected head sha didn't match (HTTP 422)");
    };
    await assert.rejects(updateBranch(other, 7, sha(7)), /didn't match/);
    const server: Gh = async () => {
      throw new Error("gh: no new commits (HTTP 502)");
    };
    await assert.rejects(updateBranch(server, 7, sha(7)), /502/);
  });

  test("trainHolders: lists every open PR with a merge-train success, ready or not", async () => {
    const holders = await trainHolders(fake(readyRoutes).gh);
    // only 106 has a success; 108's run is still in progress
    assert.deepEqual(holders, [
      {
        number: 106,
        headSha: sha(106),
        meta: { checkedMain: sha(0x2328), group: [106, 110] },
        // when the success was posted: the stall rule counts from here
        at: "2026-12-01T10:00:00Z",
      },
    ]);
    // a reopened thread makes it not ready, but it still holds the success
    const open = fixture("ready-prs.json").replace(
      /("number": 106,[\s\S]*?"isResolved": )true/,
      "$1false",
    );
    assert.deepEqual(
      (
        await trainHolders(
          fake([...readyRoutes.slice(0, 1), ...graphql(open)]).gh,
        )
      ).map((h) => h.number),
      [106],
    );
    assert.ok(
      !(await readyPrs(fake(graphql(open)).gh, REQUIRED)).some(
        (p) => p.number === 106,
      ),
    );
  });

  test("readyPrs and trainHolders: share one read of the open PR list", async () => {
    const { gh, calls } = fake(readyRoutes);
    const nodes = await openPrNodes(gh);
    const ready = await readyPrs(gh, REQUIRED, nodes);
    const holders = await trainHolders(gh, nodes);
    assert.equal(
      calls.filter((c) => c.includes("graphql")).length,
      1,
      "one graphql page for both",
    );
    assert.deepEqual(
      ready.map((p) => p.number),
      (await readyPrs(fake(readyRoutes).gh, REQUIRED)).map((p) => p.number),
    );
    assert.deepEqual(
      holders.map((h) => h.number),
      [106],
    );
  });

  test("trainHolders: a rollup cut off at 100 contexts is completed from the checks API", async () => {
    // PR 112's rollup has more contexts than were fetched
    const run = (text: string | null, conclusion = "success") =>
      JSON.stringify({
        check_runs: [
          {
            status: "completed",
            conclusion,
            started_at: "2026-12-01T10:00:00Z",
            completed_at: "2026-12-01T10:05:00Z",
            output: { text },
          },
        ],
      });
    const meta = JSON.stringify({ checkedMain: sha(0x2328), group: [112] });
    const holders = async (answer: string) => {
      const { gh, calls } = fake([
        [/check-runs\?check_name=merge-train&filter=latest/, answer],
        ...readyRoutes,
      ]);
      const got = await trainHolders(gh);
      const asked = calls.filter((c) => c.join(" ").includes("check-runs"));
      assert.equal(asked.length, 1, "only the cut-off rollup is re-read");
      assert.ok(asked[0]?.join(" ").includes(`commits/${sha(112)}/`));
      return got.find((h) => h.number === 112);
    };
    assert.deepEqual(await holders(run(meta)), {
      number: 112,
      headSha: sha(112),
      meta: { checkedMain: sha(0x2328), group: [112] },
      at: "2026-12-01T10:05:00Z",
    });
    assert.equal(await holders(run(meta, "failure")), undefined);
    assert.equal(await holders(run(null)), undefined);
    assert.equal(await holders('{"check_runs":[]}'), undefined);
    await assert.rejects(holders("{nope"), /github:/);
  });

  test("trainHolders: rejects malformed JSON", async () => {
    await assert.rejects(trainHolders(fake(graphql("{nope")).gh), /github:/);
  });

  test("mainHead: reads main's sha and refuses anything else", async () => {
    const ok = fake([[/commits\/main/, JSON.stringify({ sha: sha(5) })]]);
    assert.equal(await mainHead(ok.gh), sha(5));
    const bad = fake([[/commits\/main/, JSON.stringify({ sha: "main" })]]);
    await assert.rejects(mainHead(bad.gh), /github:/);
  });
});
