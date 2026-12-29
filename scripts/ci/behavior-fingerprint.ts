// Behavior fingerprint: a hash of what a source file does, ignoring what it
// merely says. scripts/select-tests.ts uses it to drop changed files that
// cannot change a browser test's outcome (a comment, whitespace or
// type-only edit) before it looks at the test map.
//
// A .ts/.tsx/.js/.mjs/.cjs file is transpiled with TypeScript (types erased,
// comments removed, formatting normalized by the emitter) and the output is
// hashed. Everything else, and any file with a syntax error, has no
// fingerprint: it is always treated as changed, so the check can only skip
// work, never wrongly hide a change.
//
// shortcut: bundler hints written as comments (`/* @vite-ignore */`) are
// stripped with the other comments; they only silence build warnings, so the
// browser behavior is the same. Revisit if one ever changes the emitted code.

import { createHash } from "node:crypto";
import * as ts from "typescript";

/** Extensions TypeScript can transpile; the key is how it should parse them. */
const CODE_EXTENSIONS: ReadonlySet<string> = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
]);

/** The file's extension including the dot, lowercased ("" when none). */
function extensionOf(path: string): string {
  const dot = path.lastIndexOf(".");
  return dot <= path.lastIndexOf("/") ? "" : path.slice(dot).toLowerCase();
}

/** Hash of the file's behavior, or undefined when it cannot be computed
 * (not a code file, or the source does not parse). */
export function behaviorFingerprint(
  path: string,
  source: string,
): string | undefined {
  if (!CODE_EXTENSIONS.has(extensionOf(path))) return undefined;
  const out = ts.transpileModule(source, {
    // the file name picks the parser (.tsx vs .ts) and nothing else
    fileName: path,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      removeComments: true,
      sourceMap: false,
      inlineSourceMap: false,
      allowJs: true,
    },
  });
  // transpileModule only reports syntax errors; any of them means "unknown"
  if (out.diagnostics?.length) return undefined;
  return createHash("sha256").update(out.outputText).digest("hex");
}

/** The changed files whose behavior may differ between base and head. A file
 * stays in the list unless both versions exist, both have a fingerprint and
 * the fingerprints match (so added, deleted, renamed, unreadable and
 * non-code files all count as changed). readBase/readHead return the file's
 * text, or null when it does not exist or cannot be read. */
export function behaviorChangedFiles(
  changed: readonly string[],
  readBase: (path: string) => string | null,
  readHead: (path: string) => string | null,
): string[] {
  return changed.filter((path) => {
    let base: string | null;
    let head: string | null;
    try {
      base = readBase(path);
      head = readHead(path);
    } catch {
      return true; // unreadable: assume changed
    }
    if (base === null || head === null) return true;
    const before = behaviorFingerprint(path, base);
    return before === undefined || before !== behaviorFingerprint(path, head);
  });
}
