// Distributes Playwright browser tests across CI runners.
//
// When SHARD (1-based index) and TOTAL_SHARDS are set, browser tests are
// bin-packed across shards using recorded per-test durations from the test map
// (greedy LPT), falling back to round-robin when no duration data is present.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as ts from "typescript";

/** Every name a binding declares, through nested `[a, [b]]` and `{ a, b: c }` patterns. */
function bindingNames(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((e) =>
    ts.isBindingElement(e) ? bindingNames(e.name) : [],
  );
}

/** The names a for-of loop declares. */
function loopNames(node: ts.ForOfStatement): string[] {
  const decl = ts.isVariableDeclarationList(node.initializer)
    ? node.initializer.declarations[0]
    : undefined;
  return decl ? bindingNames(decl.name) : [];
}

/** One scope per iteration of `for (const x of ["a", "b"])` or
 * `for (const [x, y] of [["a", 1], ...])`, binding each string literal to its
 * name; null when the loop isn't over such literals, so it is walked once
 * unexpanded (a title that uses its variable then fails as unbound). */
function loopScopes(
  node: ts.ForOfStatement,
  scope: ReadonlyMap<string, string>,
): ReadonlyMap<string, string>[] | null {
  let list: ts.Expression = node.expression;
  if (ts.isAsExpression(list)) list = list.expression;
  const decl = ts.isVariableDeclarationList(node.initializer)
    ? node.initializer.declarations[0]
    : undefined;
  if (!decl || !ts.isArrayLiteralExpression(list)) return null;
  const { name } = decl;
  const scopes: ReadonlyMap<string, string>[] = [];
  for (const el of list.elements) {
    const iterScope = new Map(scope);
    if (ts.isIdentifier(name)) {
      if (!ts.isStringLiteral(el)) return null;
      iterScope.set(name.text, el.text);
    } else if (ts.isArrayBindingPattern(name)) {
      const tuple = ts.isAsExpression(el) ? el.expression : el;
      if (!ts.isArrayLiteralExpression(tuple)) return null;
      // Every declared name shadows an outer one; only direct string values bind.
      for (const n of bindingNames(name)) iterScope.delete(n);
      name.elements.forEach((binding, i) => {
        const value = tuple.elements[i];
        if (
          ts.isBindingElement(binding) &&
          ts.isIdentifier(binding.name) &&
          value &&
          ts.isStringLiteral(value)
        ) {
          iterScope.set(binding.name.text, value.text);
        }
      });
    } else {
      return null;
    }
    scopes.push(iterScope);
  }
  return scopes;
}

/** Modifiers that also register a test when called as `test.<modifier>(title, body)`. */
const TEST_MODIFIERS = new Set(["skip", "only", "fixme", "fail"]);

/** True for `test(title, ...)`, and for `test.skip(title, body)` and the other
 * modifiers when the last argument is the test body; `test.skip(condition,
 * reason)` inside a test registers nothing. */
function isTestCall(
  fn: ts.Expression,
  args: ts.NodeArray<ts.Expression>,
): boolean {
  if (ts.isIdentifier(fn)) return fn.text === "test" && args.length > 0;
  const body = args[args.length - 1];
  return (
    ts.isPropertyAccessExpression(fn) &&
    ts.isIdentifier(fn.expression) &&
    fn.expression.text === "test" &&
    TEST_MODIFIERS.has(fn.name.text) &&
    args.length >= 2 &&
    body !== undefined &&
    (ts.isArrowFunction(body) || ts.isFunctionExpression(body))
  );
}

/** Every Playwright spec file belonging to the sharded client suite. */
export const CLIENT_SPECS = [
  "adult.spec.ts",
  "apartment-civic.spec.ts",
  "avatar.spec.ts",
  "budgets.spec.ts",
  "city.spec.ts",
  "dream-city.spec.ts",
  "hud-a11y.spec.ts",
  "venues.spec.ts",
] as const;

const CLIENT_SPEC_PATHS = new Set<string>(
  CLIENT_SPECS.map((name) => `tests/${name}`),
);

/** True when `file` (repo-relative path) is one of the client suite specs. */
export function isClientSpec(file: string): boolean {
  return CLIENT_SPEC_PATHS.has(file);
}

/** Extracts test titles across every spec file in CLIENT_SPECS, in spec order. */
export function extractAllClientTestTitles(): string[] {
  return CLIENT_SPECS.flatMap((name) => extractTestTitles(`tests/${name}`));
}

/** Extracts test titles from a Playwright spec file in file definition order. */
export function extractTestTitles(filePath: string): string[] {
  const content = readFileSync(filePath, "utf-8");
  const sf = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
  );
  const titles: string[] = [];

  /** Throws with the spec position, so a title the shards would mis-select fails the config load. */
  function fail(node: ts.Node, what: string): never {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    throw new Error(
      `${filePath}:${line + 1}: cannot resolve test title, ${what} \`${node.getText(sf)}\``,
    );
  }

  function visit(
    node: ts.Node,
    scope: ReadonlyMap<string, string> = new Map(),
  ): void {
    if (ts.isForOfStatement(node)) {
      const scopes = loopScopes(node, scope);
      if (scopes) {
        for (const iterScope of scopes) visit(node.statement, iterScope);
        return;
      }
      // Walked unexpanded: its variables shadow outer ones, so drop them.
      const inner = new Map(scope);
      for (const name of loopNames(node)) inner.delete(name);
      ts.forEachChild(node, (child) => visit(child, inner));
      return;
    }

    if (ts.isCallExpression(node)) {
      const fn = node.expression;
      if (isTestCall(fn, node.arguments)) {
        const arg0 = node.arguments[0];
        if (arg0 && ts.isStringLiteralLike(arg0)) {
          titles.push(arg0.text);
        } else if (arg0 && ts.isTemplateExpression(arg0)) {
          let resolved = arg0.head.text;
          for (const span of arg0.templateSpans) {
            const value = ts.isIdentifier(span.expression)
              ? scope.get(span.expression.text)
              : undefined;
            if (value === undefined) fail(span.expression, "unbound");
            resolved += value + span.literal.text;
          }
          titles.push(resolved);
        }
      }
    }

    ts.forEachChild(node, (child) => visit(child, scope));
  }

  visit(sf);
  return titles;
}

/** Reads recorded per-test durations (in ms) from a test-map directory. */
export function readTestDurations(dir: string): Map<string, number> {
  const durations = new Map<string, number>();
  if (!dir || !existsSync(dir)) return durations;
  for (const name of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (!name.endsWith(".jsonl")) continue;
    for (const line of readFileSync(join(dir, name), "utf8").split("\n")) {
      if (!line.trim()) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        continue;
      }
      if (typeof parsed !== "object" || parsed === null) continue;
      const title: unknown = Reflect.get(parsed, "title");
      const durationMs: unknown = Reflect.get(parsed, "durationMs");
      if (
        typeof title === "string" &&
        typeof durationMs === "number" &&
        Number.isFinite(durationMs) &&
        durationMs > 0
      ) {
        durations.set(title, Math.max(durations.get(title) ?? 0, durationMs));
      }
    }
  }
  return durations;
}

/** Assigns tests to shards using greedy LPT bin-packing when durations are
 * available, falling back to round-robin otherwise. */
function selectShardTitles(
  filtered: readonly string[],
  shard: number,
  totalShards: number,
  durations?: ReadonlyMap<string, number>,
): string[] {
  if (durations && durations.size > 0) {
    const known = filtered
      .map((t) => durations.get(t))
      .filter(
        (d): d is number => d !== undefined && Number.isFinite(d) && d > 0,
      )
      .sort((a, b) => a - b);
    if (known.length > 0) {
      const fallback = known[Math.floor(known.length / 2)] ?? 1;
      const items = filtered
        .map((title, index) => {
          const d = durations.get(title);
          return {
            title,
            index,
            duration:
              d !== undefined && Number.isFinite(d) && d > 0 ? d : fallback,
          };
        })
        .sort((a, b) => b.duration - a.duration || a.index - b.index);
      const loads = Array.from({ length: totalShards }, () => 0);
      const bins: string[][] = Array.from({ length: totalShards }, () => []);
      for (const item of items) {
        let minBin = 0;
        for (let b = 1; b < totalShards; b++) {
          if ((loads[b] ?? 0) < (loads[minBin] ?? 0)) minBin = b;
        }
        bins[minBin]?.push(item.title);
        loads[minBin] = (loads[minBin] ?? 0) + item.duration;
      }
      return bins[shard - 1] ?? [];
    }
  }
  return filtered.filter((_, i) => i % totalShards === shard - 1);
}

/** Given a list of titles, a shard (1-based), total shards, and an optional grep regex string,
 * returns the grep RegExp matching only the tests for this shard. */
export function computeShardGrep(
  allTitles: readonly string[],
  shard: number,
  totalShards: number,
  baseGrep?: string,
  durations?: ReadonlyMap<string, number>,
): RegExp {
  // Shards grep the end of the title path, so a title must not repeat or end another one.
  allTitles.forEach((title, i) => {
    const other = allTitles.find(
      (t, j) => j !== i && (t === title || t.endsWith(` ${title}`)),
    );
    if (other !== undefined) {
      throw new Error(`test title "${title}" collides with "${other}"`);
    }
  });
  const filter = baseGrep ? new RegExp(baseGrep) : null;
  const filtered = filter ? allTitles.filter((t) => filter.test(t)) : allTitles;
  const selected = selectShardTitles(filtered, shard, totalShards, durations);
  if (selected.length === 0) {
    return /$^/;
  }
  const escaped = selected.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?:^|\\s)(?:${escaped.join("|")})(?:\\s+@[\\w-]+)*$`);
}
