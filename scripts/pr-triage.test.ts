// Run the actual triage workflow script against mocked GitHub responses.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";

const workflow = readFileSync(
  new URL("../.github/workflows/pr-triage.yml", import.meta.url),
  "utf8",
);
const source = workflow
  .split("          node - <<'EOF'\n")[1]
  ?.split("          EOF")[0]
  ?.replace(/^ {10}/gm, "");
assert.ok(source);

for (const scenario of [
  "recover",
  "no-token",
  "up-to-date",
  "new-head",
  "queued",
  "paginated",
  "human-comment",
  "failed-update",
]) {
  test(`PR triage: ${scenario}`, () => {
    const calls: string[] = [];
    const check = (name: string, id: number, conclusion: string) => ({
      __typename: "CheckRun",
      name,
      databaseId: id,
      conclusion,
      status: conclusion ? "COMPLETED" : "QUEUED",
      checkSuite: {
        workflowRun: { databaseId: 42, workflow: { name: "PR screenshots" } },
      },
    });
    const contexts = [
      check("pick", 10, "CANCELLED"),
      check("screenshot-review", 11, "FAILURE"),
    ];
    if (scenario === "queued") contexts.push(check("pick", 20, ""));
    const pr = {
      number: 1,
      headRefName: "feat/test",
      isDraft: false,
      isCrossRepository: false,
      mergeable: "MERGEABLE",
      headRefOid: "abc",
      comments: {
        pageInfo: { hasPreviousPage: false },
        nodes: [
          {
            databaseId: 5,
            body: "<!-- pr-triage-conflict --> human text",
            author: { login: "person" },
          },
        ],
      },
      commits: {
        nodes: [
          {
            commit: {
              oid: "abc",
              statusCheckRollup: {
                contexts: {
                  nodes: contexts,
                  pageInfo: {
                    hasNextPage: scenario === "paginated",
                    endCursor: "next",
                  },
                },
              },
            },
          },
        ],
      },
    };
    const processState = {
      env: {
        GH_REPO: "test/repo",
        GH_TOKEN: "workflow",
        ...(scenario === "no-token" ? {} : { LANDER_TOKEN: "app" }),
      },
      exitCode: 0,
    };
    const execute = (_command: string, args: string[]) => {
      const command = args.join(" ");
      calls.push(command);
      if (command.includes("query=query(") && command.includes("pullRequests("))
        return JSON.stringify({
          data: {
            repository: {
              pullRequests: { nodes: [pr], pageInfo: { hasNextPage: false } },
            },
          },
        });
      if (command.includes("query=query(") && command.includes("object(oid:"))
        return JSON.stringify({
          data: {
            repository: {
              object: {
                statusCheckRollup: {
                  contexts: {
                    nodes: [check("pick", 30, "")],
                    pageInfo: { hasNextPage: false },
                  },
                },
              },
            },
          },
        });
      if (command.includes("update-branch")) {
        if (scenario === "up-to-date")
          throw Error("There are no new commits on the base branch");
        if (scenario === "new-head" || scenario === "failed-update")
          throw Error("head mismatch");
        return "{}";
      }
      if (args[0] === "pr") return "abc";
      if (command.includes("/rerun")) return "{}";
      throw Error(`Unexpected command: ${command}`);
    };
    runInNewContext(source, {
      require: () => ({ execFileSync: execute }),
      process: processState,
      console: { log() {}, error() {} },
      Atomics: { wait() {} },
      Int32Array,
      SharedArrayBuffer,
    });
    assert.equal(
      calls.some((c) => c.includes("/comments/")),
      false,
      "Human comments must never be modified",
    );
    assert.equal(
      calls.some((c) => c.includes("update-branch")),
      !["no-token", "queued", "paginated"].includes(scenario),
    );
    assert.equal(
      calls.some((c) => c.includes("/rerun")),
      scenario === "up-to-date",
    );
    assert.equal(
      processState.exitCode,
      ["no-token", "new-head", "failed-update"].includes(scenario) ? 1 : 0,
    );
    for (const call of calls.filter((c) => c.includes("update-branch")))
      assert.match(call, /expected_head_sha=abc/);
  });
}
