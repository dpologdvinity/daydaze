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
import { join } from "node:path";
import { after, before, describe, test } from "node:test";

/** What the local server answers every request with. */
let reply: { status: number; body: string } = { status: 200, body: "" };
let server: Server;
let port = 0;
let root = "";

before(async () => {
  server = createServer((_req, res) => {
    res.statusCode = reply.status;
    res.end(reply.body);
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
  stub("unzip", "printf 'glTF----'"); // the Kenney plots are valid GLBs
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

/** Runs a script from a scratch tree whose public/models/<dir>/<model> is "good". */
async function runImport(
  script: string,
  dir: string,
  model: string,
): Promise<{ status: number | null; kept: string }> {
  const tree = mkdtempSync(join(root, "tree-"));
  mkdirSync(join(tree, "scripts", "imports"), { recursive: true });
  const copy = join(tree, "scripts", "imports", script);
  copyFileSync(new URL(script, import.meta.url).pathname, copy);
  const out = join(tree, "public", "models", dir);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, model), "good model");
  const status = await new Promise<number | null>((done) => {
    const p = spawn("bash", [copy], {
      env: { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}` },
      stdio: "ignore",
    });
    p.on("close", done);
  });
  return { status, kept: readFileSync(join(out, model), "utf8") };
}

describe("import scripts and bad downloads", () => {
  for (const [script, dir, model] of [
    ["import-farm.sh", "farm", "barn.glb"],
    ["import-garden.sh", "garden", "shed.glb"],
  ] as const) {
    test(`${script}: an HTTP 404 fails the script and keeps the model`, async () => {
      reply = { status: 404, body: "<html>Not found</html>" };
      const r = await runImport(script, dir, model);
      assert.notEqual(r.status, 0);
      assert.equal(r.kept, "good model");
    });

    test(`${script}: an HTML page that is not a GLB fails and keeps the model`, async () => {
      reply = { status: 200, body: "<html>Rate limited</html>" };
      const r = await runImport(script, dir, model);
      assert.notEqual(r.status, 0);
      assert.equal(r.kept, "good model");
    });
  }

  test("import-farm.sh still copies a real GLB that cannot be optimized", async () => {
    reply = { status: 200, body: "glTF-binary-bytes" };
    const r = await runImport("import-farm.sh", "farm", "barn.glb");
    assert.equal(r.status, 0);
    assert.equal(r.kept, "glTF-binary-bytes");
  });
});
