// Distributes Playwright browser tests round-robin across CI runners.
//
// When SHARD (1-based index) and TOTAL_SHARDS are set, browser tests are
// distributed modulo the shard index instead of contiguous slicing. This
// balances heavy interactive minigames at the bottom of client.spec.ts evenly
// across all runners, flattening wall-clock runtime.

import { readFileSync } from "node:fs";
import * as ts from "typescript";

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

  function visit(
    node: ts.Node,
    scope: ReadonlyMap<string, string> = new Map(),
  ): void {
    if (ts.isForOfStatement(node)) {
      const newScope = new Map(scope);
      let arrayLiteral: ts.ArrayLiteralExpression | null = null;
      let exp: ts.Expression = node.expression;
      if (ts.isAsExpression(exp)) exp = exp.expression;
      if (ts.isArrayLiteralExpression(exp)) arrayLiteral = exp;

      if (arrayLiteral && ts.isVariableDeclarationList(node.initializer)) {
        const decl = node.initializer.declarations[0];
        if (decl && ts.isIdentifier(decl.name)) {
          const varName = decl.name.text;
          for (const el of arrayLiteral.elements) {
            if (ts.isStringLiteral(el)) {
              const iterScope = new Map(newScope);
              iterScope.set(varName, el.text);
              visit(node.statement, iterScope);
            }
          }
          return;
        } else if (decl && ts.isArrayBindingPattern(decl.name)) {
          const bindings = decl.name.elements.map((e) =>
            ts.isBindingElement(e) && ts.isIdentifier(e.name)
              ? e.name.text
              : null,
          );
          for (const el of arrayLiteral.elements) {
            let subArray: ts.Expression = el;
            if (ts.isAsExpression(subArray)) subArray = subArray.expression;
            if (ts.isArrayLiteralExpression(subArray)) {
              const iterScope = new Map(newScope);
              subArray.elements.forEach((subEl, idx) => {
                const bName = bindings[idx];
                if (bName && ts.isStringLiteral(subEl)) {
                  iterScope.set(bName, subEl.text);
                }
              });
              visit(node.statement, iterScope);
            }
          }
          return;
        }
      }
    }

    if (ts.isCallExpression(node)) {
      const fn = node.expression;
      if (
        ts.isIdentifier(fn) &&
        fn.text === "test" &&
        node.arguments.length > 0
      ) {
        const arg0 = node.arguments[0];
        if (arg0 && ts.isStringLiteralLike(arg0)) {
          titles.push(arg0.text);
        } else if (arg0 && ts.isTemplateExpression(arg0)) {
          let resolved = arg0.head.text;
          for (const span of arg0.templateSpans) {
            if (ts.isIdentifier(span.expression)) {
              resolved +=
                (scope.get(span.expression.text) ?? "") + span.literal.text;
            }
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
  const filter = baseGrep ? new RegExp(baseGrep) : null;
  const filtered = filter ? allTitles.filter((t) => filter.test(t)) : allTitles;
  const selected = filtered.filter((_, i) => i % totalShards === shard - 1);
  if (selected.length === 0) {
    return /$^/;
  }
  const escaped = selected.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?:^|\\s)(?:${escaped.join("|")})(?:\\s+@[\\w-]+)*$`);
}
