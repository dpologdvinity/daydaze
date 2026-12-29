// Tests that import-farm.sh and import-garden.sh stop on a bad download instead
// of copying an HTTP error page over a committed model. Each script runs from a
// scratch copy of the repo layout with stub blender, unzip and npx, and a curl
// wrapper that sends the poly.pizza URLs to a local HTTP server (the real curl
// does the transfer, so its -f handling is what is tested).

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

/** A 12-byte GLB header whose length field matches its size (`bytes` long when padded). */
function glb(declared = 16, size = 16): Buffer {
  const b = Buffer.alloc(size);
  b.write("glTF", 0, "latin1");
  b.writeUInt32LE(2, 4);
  b.writeUInt32LE(declared, 8);
  return b;
}

/** What the local server answers a request path with (default: `reply`). */
type Reply = { status: number; body: string | Buffer };
let reply: Reply = { status: 200, body: "" };
/** Per-path overrides, to make one model's download differ from the rest. */
let overrides = new Map<string, Reply>();
let server: Server;
let port = 0;
let root = "";

before(async () => {
  server = createServer((req, res) => {
    const r = overrides.get(req.url ?? "") ?? reply;
    res.statusCode = r.status;
    res.end(r.body);
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object", "server has a TCP address");
  port = addr.port;
  root = mkdtempSync(join(tmpdir(), "import-downloads-"));
  const bin = join(root, "bin");
  mkdirSync(bin);
  const stub = (name: string, body: string): void => {
    writeFileSync(join(bin, name), `#!/usr/bin/env bash\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  stub("blender", "exit 0");
  stub("npx", "exit 1"); // gltf-transform cannot optimize anything
  // the Kenney plots are valid 16-byte GLBs
  stub("unzip", "printf 'glTF\\002\\0\\0\\0\\020\\0\\0\\0\\0\\0\\0\\0'");
  const realCurl = execFileSync("which", ["curl"], { encoding: "utf8" }).trim();
  stub(
    "curl",
    `args=(); for a in "$@"; do args+=("\${a/https:\\/\\/static.poly.pizza/http://127.0.0.1:${port}}"); done\nexec ${realCurl} "\${args[@]}"`,
  );
});

after(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

/** The Poly Pizza id each script downloads its last-sorted model from (see the scripts). */
const GARDEN_WATERING_CAN = "/f87b9c71-1038-49d8-8e13-2656a13d32e9.glb";

/**
 * Runs a script from a scratch tree whose public/models/<dir> already holds
 * "good model" for each name in `existing`; returns the exit status and what
 * each of those files holds afterwards.
 */
async function runImport(
  script: string,
  dir: string,
  existing: string[],
): Promise<{ status: number | null; files: Record<string, string> }> {
  const tree = mkdtempSync(join(root, "tree-"));
  mkdirSync(join(tree, "scripts", "imports"), { recursive: true });
  const copy = join(tree, "scripts", "imports", script);
  copyFileSync(fileURLToPath(new URL(script, import.meta.url)), copy);
  const out = join(tree, "public", "models", dir);
  mkdirSync(out, { recursive: true });
  for (const name of existing) writeFileSync(join(out, name), "good model");
  const status = await new Promise<number | null>((done) => {
    const p = spawn("bash", [copy], {
      env: { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}` },
      stdio: "ignore",
    });
    p.on("close", done);
  });
  return {
    status,
    files: Object.fromEntries(
      existing.map((n) => [n, readFileSync(join(out, n), "utf8")]),
    ),
  };
}

describe("import scripts and bad downloads", () => {
  for (const [script, dir, model] of [
    ["import-farm.sh", "farm", "barn.glb"],
    ["import-garden.sh", "garden", "shed.glb"],
  ] as const) {
    const bad: [string, Reply][] = [
      ["an HTTP 404", { status: 404, body: "<html>Not found</html>" }],
      ["an HTML page", { status: 200, body: "<html>Rate limited</html>" }],
      // starts with the glTF magic but is cut short: the header says 64 bytes
      ["a truncated GLB", { status: 200, body: glb(64, 16) }],
    ];
    for (const [what, r] of bad) {
      test(`${script}: ${what} fails the script and keeps the model`, async () => {
        reply = r;
        overrides = new Map();
        const res = await runImport(script, dir, [model]);
        assert.notEqual(res.status, 0);
        assert.deepEqual(res.files, { [model]: "good model" });
      });
    }
  }

  test("import-garden.sh replaces nothing when a later model fails", async () => {
    // shed and compost-bin download fine; watering-can (processed last) is an HTML page
    reply = { status: 200, body: glb() };
    overrides = new Map([
      [GARDEN_WATERING_CAN, { status: 200, body: "<html>Rate limited</html>" }],
    ]);
    const names = ["compost-bin.glb", "shed.glb", "watering-can.glb"];
    const res = await runImport("import-garden.sh", "garden", names);
    assert.notEqual(res.status, 0);
    assert.deepEqual(
      res.files,
      Object.fromEntries(names.map((n) => [n, "good model"])),
    );
  });

  test("import-farm.sh still copies a real GLB that cannot be optimized", async () => {
    reply = { status: 200, body: glb() };
    overrides = new Map();
    const res = await runImport("import-farm.sh", "farm", ["barn.glb"]);
    assert.equal(res.status, 0);
    assert.equal(res.files["barn.glb"], glb().toString("utf8"));
  });
});
