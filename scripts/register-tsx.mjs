// `node --import ./scripts/register-tsx.mjs`: compiles .tsx files so component
// tests can import React components under `node --test` (strip-types alone
// rejects .tsx). It only strips types and transforms JSX; type checking is CI's
// job. Inline source maps preserve original TSX locations for stack traces and
// Node's native coverage reporter (`--enable-source-maps`).
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith(".tsx")) return nextLoad(url, context);
    const fileName = fileURLToPath(url);
    const { outputText, sourceMapText } = ts.transpileModule(
      readFileSync(fileName, "utf8"),
      {
        fileName,
        compilerOptions: {
          target: ts.ScriptTarget.ESNext,
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSX,
          sourceMap: true,
          inlineSources: true,
        },
      },
    );
    const map = JSON.parse(sourceMapText);
    // The compiler inserts the JSX runtime import on an unmapped first line.
    // Anchor that synthetic module prologue at the original file's start
    // (generated column, source index, original line and column all zero).
    // Otherwise Node starts module coverage at the first surviving mapped
    // declaration and falsely reports preceding comments/type-only imports
    // as missed. The zero-valued segment preserves all following deltas.
    if (map.mappings.startsWith(";")) map.mappings = `AAAA${map.mappings}`;
    const inlineMap = Buffer.from(JSON.stringify(map)).toString("base64");
    const source = outputText.replace(
      /\/\/# sourceMappingURL=[^\r\n]*$/,
      `//# sourceMappingURL=data:application/json;base64,${inlineMap}`,
    );
    return { format: "module", source, shortCircuit: true };
  },
});
