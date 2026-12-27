// Runs docs/agents/scripts/gh-retry.sh against a fake `gh` to check which
// failures it retries and which it passes through.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const script = join(
  import.meta.dirname,
  "../../docs/agents/scripts/gh-retry.sh",
);

/** Fake gh: the first `limited` calls fail with `stderr`/`stdout`, later ones print "ok". */
async function run(
  t: test.TestContext,
  fake: {
    limited: number;
    stderr?: string;
    stdout?: string;
    rc?: number;
    resetIn?: number; // seconds until the quota resets
  },
  args: string[] = ["pr", "list"],
  opts: { input?: string; env?: Record<string, string> } = {},
) {
  const dir = await mkdtemp(join(tmpdir(), "gh-retry-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const count = join(dir, "count");
  await writeFile(count, "0");
  await writeFile(
    join(dir, "gh"),
    `#!/usr/bin/env bash
if [ "$1" = api ] && [ "$2" = rate_limit ]; then echo $(( $(date +%s) + ${fake.resetIn ?? -100} )); exit 0; fi
[ "$1" = api ] && [ "$2" = x ] && [ "$(cat)" != payload ] && { echo "stdin lost" >&2; exit 9; }
n=$(( $(cat ${count}) + 1 )); echo $n > ${count}
if [ $n -le ${fake.limited} ]; then
  printf '%s' ${JSON.stringify(fake.stdout ?? "")}; echo ${JSON.stringify(fake.stderr ?? "")} >&2; exit ${fake.rc ?? 1}
fi
echo ok; echo warning >&2
`,
  );
  // Shim sleep so tests are instant; it records each requested delay.
  await writeFile(
    join(dir, "sleep"),
    `#!/usr/bin/env bash\necho $1 >> ${join(dir, "sleeps")}\n`,
  );
  await chmod(join(dir, "gh"), 0o755);
  await chmod(join(dir, "sleep"), 0o755);
  const r = spawnSync("bash", [script, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${dir}:${process.env.PATH}`,
      GH_RETRY_TRIES: "3",
      ...opts.env,
    },
    input: opts.input,
  });
  const sleeps = (await readFile(join(dir, "sleeps"), "utf8").catch(() => ""))
    .split("\n")
    .filter(Boolean)
    .map(Number);
  return { ...r, sleeps, calls: Number(await readFile(count, "utf8")) };
}

test("non-rate-limit failures pass through without retrying", async (t) => {
  const r = await run(t, { limited: 9, stderr: "HTTP 404: Not Found", rc: 1 });
  assert.equal(r.status, 1);
  assert.equal(r.calls, 1);
});

test("success keeps stdout clean and sends diagnostics to stderr", async (t) => {
  const r = await run(t, { limited: 0 });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "ok\n");
  assert.match(r.stderr, /warning/);
});

test("a primary rate limit is retried until it succeeds", async (t) => {
  const r = await run(t, {
    limited: 2,
    stderr: "HTTP 403: API rate limit exceeded",
  });
  assert.equal(r.status, 0);
  assert.equal(r.calls, 3);
  assert.equal(r.sleeps.length, 2);
});

test("a GraphQL RATE_LIMITED error in a successful response is retried", async (t) => {
  const r = await run(
    t,
    { limited: 1, rc: 0, stdout: '{"errors":[{"type":"RATE_LIMITED"}]}' },
    ["api", "graphql", "-f", "query=x"],
  );
  assert.equal(r.status, 0);
  assert.equal(r.calls, 2);
});

test("a secondary limit backs off by attempt, not by the core reset", async (t) => {
  const r = await run(t, {
    limited: 1,
    stderr: "You have exceeded a secondary rate limit",
    resetIn: 5000,
  });
  assert.equal(r.calls, 2);
  assert.ok(r.sleeps[0] !== undefined && r.sleeps[0] >= 60 && r.sleeps[0] < 75);
});

test("the last failed attempt does not sleep and fails", async (t) => {
  const r = await run(t, { limited: 9, stderr: "HTTP 429" });
  assert.notEqual(r.status, 0);
  assert.equal(r.calls, 3);
  assert.equal(r.sleeps.length, 2);
});

test("a reset beyond the max wait fails at once with the original error", async (t) => {
  const r = await run(t, {
    limited: 9,
    stderr: "HTTP 403: API rate limit exceeded",
    resetIn: 3000,
  });
  assert.notEqual(r.status, 0);
  assert.equal(r.calls, 1);
  assert.equal(r.sleeps.length, 0);
  assert.match(r.stderr, /rate limit exceeded/);
});

test("a successful call whose output mentions a rate limit is not retried", async (t) => {
  const r = await run(t, { limited: 0 }, [
    "api",
    "graphql",
    "-f",
    "query=rate limit",
  ]);
  assert.equal(r.calls, 1);
  assert.equal(r.status, 0);
});

test("GH_RETRY_TRIES must be a positive integer", async (t) => {
  const r = await run(t, { limited: 0 }, ["pr", "list"], {
    env: { GH_RETRY_TRIES: "0" },
  });
  assert.equal(r.status, 2);
  assert.equal(r.calls, 0);
});

test("a stdin pipe is replayed on every attempt", async (t) => {
  const r = await run(
    t,
    { limited: 1, stderr: "HTTP 429" },
    ["api", "x", "--input", "-"],
    {
      input: "payload",
    },
  );
  assert.equal(r.status, 0);
  assert.equal(r.calls, 2);
});

for (const args of [
  ["pr", "list"],
  ["pr", "create", "--title", "-"],
]) {
  test(`no stdin wait: gh ${args.join(" ")}`, async (t) => {
    await noStdin(t, args);
  });
}

test("equals-form stdin options are replayed", async (t) => {
  const r = await run(
    t,
    { limited: 1, stderr: "HTTP 429" },
    ["api", "x", "--input=-"],
    { input: "payload" },
  );
  assert.equal(r.calls, 2);
});

async function noStdin(t: test.TestContext, args: string[]) {
  const dir = await mkdtemp(join(tmpdir(), "gh-retry-pipe-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, "gh"), "#!/usr/bin/env bash\necho ok\n");
  await chmod(join(dir, "gh"), 0o755);
  // An open pipe that never closes, like an agent shell's stdin.
  const r = spawnSync(
    "bash",
    ["-c", `bash ${script} ${args.join(" ")} < <(sleep 30)`],
    {
      encoding: "utf8",
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
      timeout: 10_000,
    },
  );
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "ok\n");
}
