// Distributes Playwright browser tests round-robin across CI runners.
//
// When SHARD (1-based index) and TOTAL_SHARDS are set, browser tests are
// distributed modulo the shard index instead of contiguous slicing. This
// balances heavy interactive minigames at the bottom of client.spec.ts evenly
// across all runners, flattening wall-clock runtime.

import { readFileSync } from "node:fs";
import * as ts from "typescript";

/** The names a for-of loop declares: `x` in `const x`, `x` and `y` in `const [x, y]`. */
function loopNames(node: ts.ForOfStatement): string[] {
  const decl = ts.isVariableDeclarationList(node.initializer)
    ? node.initializer.declarations[0]
    : undefined;
  if (!decl) return [];
  if (ts.isIdentifier(decl.name)) return [decl.name.text];
  if (!ts.isArrayBindingPattern(decl.name)) return [];
  return decl.name.elements.flatMap((e) =>
    ts.isBindingElement(e) && ts.isIdentifier(e.name) ? [e.name.text] : [],
  );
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
      name.elements.forEach((binding, i) => {
        const value = tuple.elements[i];
        // A non-string value leaves the name unbound, shadowing any outer one.
        if (ts.isBindingElement(binding) && ts.isIdentifier(binding.name)) {
          iterScope.delete(binding.name.text);
        }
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

/** Given a list of titles, a shard (1-based), total shards, and an optional grep regex string,
 * returns the grep RegExp matching only the tests for this shard. */
export function computeShardGrep(
  allTitles: readonly string[],
  shard: number,
  totalShards: number,
  baseGrep?: string,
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
  const selected = filtered.filter((_, i) => i % totalShards === shard - 1);
  if (selected.length === 0) {
    return /$^/;
  }
  const escaped = selected.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?:^|\\s)(?:${escaped.join("|")})(?:\\s+@[\\w-]+)*$`);
}
