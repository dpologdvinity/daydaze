// Tests for the behavior fingerprint that lets test selection ignore
// comment-only, whitespace-only and type-only edits.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  behaviorChangedFiles,
  behaviorFingerprint,
} from "./behavior-fingerprint.ts";

const BASE = `import { a } from "./a.ts";
// the answer
export const x: number = a + 1;
export function f(n: number) {
  return n * 2;
}
`;

const fp = (src: string, path = "src/x.ts") => behaviorFingerprint(path, src);

test("a comment-only edit keeps the fingerprint", () => {
  const edited = BASE.replace("// the answer", "/* a longer\n note */").concat(
    "// trailing\n",
  );
  assert.equal(fp(edited), fp(BASE));
  assert.notEqual(fp(BASE), undefined);
});

test("a whitespace-only edit keeps the fingerprint", () => {
  const edited = BASE.replace("return n * 2;", "\n\n      return   n*2 ;\n");
  assert.equal(fp(edited), fp(BASE));
});

test("a type-only edit keeps the fingerprint", () => {
  const edited = BASE.replace(": number = a", ": 2 | 3 = a").concat(
    "export interface Extra { id: string }\nexport type T = Extra[];\n",
  );
  assert.equal(fp(edited), fp(BASE));
  assert.equal(fp(BASE.replace("n: number", "n: bigint")), fp(BASE));
});

test("a changed literal, renamed identifier or added statement changes it", () => {
  assert.notEqual(fp(BASE.replace("a + 1", "a + 2")), fp(BASE));
  assert.notEqual(fp(BASE.replace("function f", "function g")), fp(BASE));
  assert.notEqual(fp(BASE.concat("console.log(x);\n")), fp(BASE));
});

test("broken syntax and non-code files have no fingerprint", () => {
  assert.equal(fp("export const = ;"), undefined);
  assert.equal(fp('{"a": 1}', "package.json"), undefined);
  assert.equal(fp("a { color: red }", "src/x.css"), undefined);
  assert.equal(fp("x", "Makefile"), undefined);
  assert.equal(fp("x", "dir.d/noext"), undefined);
});

test("bundler directive comments and declaration files are not ignored", () => {
  const imp = "export const m = (u: string) => import(u);\n";
  const vite = imp.replace("(u)", "(/* @vite-ignore */ u)");
  assert.notEqual(fp(vite), fp(imp));
  assert.equal(fp(vite), fp(vite.replace("@vite-ignore", "@vite-ignore ")));
  assert.notEqual(
    fp("export const a = /* #__PURE__ */ f();"),
    fp("export const a = f();"),
  );
  assert.equal(fp("export type A = 1;", "src/types.d.ts"), undefined);
});

test("tsx and js flavors parse and hash", () => {
  const tsx = "export const C = () => <div>{/* hi */}hello</div>;";
  assert.notEqual(fp(tsx, "src/C.tsx"), undefined);
  assert.equal(
    fp(tsx.replace("{/* hi */}", ""), "src/C.tsx"),
    fp(tsx, "src/C.tsx"),
  );
  assert.notEqual(fp("module.exports = 1;", "a.cjs"), undefined);
  assert.notEqual(fp("export default 1;", "a.MJS"), undefined);
  assert.notEqual(fp("export default 1;", "a.js"), undefined);
});

test("behaviorChangedFiles drops only provably equivalent files", () => {
  const base: Record<string, string> = {
    "src/same.ts": BASE,
    "src/code.ts": BASE,
    "src/gone.ts": BASE,
    "src/broken.ts": "export const = ;",
    "data.json": "{}",
  };
  const head: Record<string, string> = {
    "src/same.ts": `// new comment\n${BASE}`,
    "src/code.ts": BASE.replace("a + 1", "a + 3"),
    "src/new.ts": BASE,
    "src/broken.ts": "export const = ;",
    "data.json": "{}",
  };
  const kept = behaviorChangedFiles(
    Object.keys({ ...base, ...head }),
    (p) => base[p] ?? null,
    (p) => head[p] ?? null,
  );
  assert.deepEqual(kept.sort(), [
    "data.json",
    "src/broken.ts",
    "src/code.ts",
    "src/gone.ts",
    "src/new.ts",
  ]);
});

test("a reader that throws keeps the file", () => {
  const boom = () => {
    throw new Error("no such revision");
  };
  assert.deepEqual(
    behaviorChangedFiles(["src/a.ts"], boom, () => BASE),
    ["src/a.ts"],
  );
});
