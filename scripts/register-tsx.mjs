// `node --import ./scripts/register-tsx.mjs`: compiles .tsx files with esbuild
// so component tests can import React components under `node --test`
// (strip-types alone rejects .tsx). It only strips types and transforms JSX;
// type checking is CI's job.
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith(".tsx")) return nextLoad(url, context);
    const { code } = transformSync(readFileSync(fileURLToPath(url), "utf8"), {
      loader: "tsx",
      jsx: "automatic",
      format: "esm",
      sourcefile: url,
    });
    return { format: "module", source: code, shortCircuit: true };
  },
});
