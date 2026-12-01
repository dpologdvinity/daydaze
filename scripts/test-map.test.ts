// Tests for the repo paths the browser test map records (tests/test-map.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { repoPath } from "../tests/test-map.ts";

test("repoPath maps dev-server URLs to repo files", () => {
  const url = (p: string) => `http://localhost:5173${p}`;
  assert.equal(repoPath(url("/src/game/zoo.ts?t=1")), "src/game/zoo.ts");
  // the client imports server/src/chatFilter.ts, so select-tests can match it
  assert.equal(
    repoPath(url("/server/src/chatFilter.ts")),
    "server/src/chatFilter.ts",
  );
  assert.equal(repoPath(url("/models/bowl.glb")), "public/models/bowl.glb");
  assert.equal(repoPath(url("/node_modules/.vite/deps/three.js")), null);
  assert.equal(repoPath("https://example.com/src/a.ts"), null);
});
