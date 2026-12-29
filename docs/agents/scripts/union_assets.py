"""union_assets.py <file>: resolve merge conflicts in a Markdown table by keeping both sides' rows (no duplicates).

Rewrites <file> in place (docs/assets.md and similar row-per-line tables):
conflict marker lines are dropped, and a line inside a conflict that already
appeared earlier in the file is skipped, so rows both branches added stay once.
Lines outside conflicts are kept untouched even when repeated. Run from any
directory: it only reads the path argument. See README.md in this directory.
"""
import sys

path = sys.argv[1]
# out: result lines; seen: every line kept so far; inside: within a conflict block.
out, seen, inside = [], set(), False
for line in open(path, encoding="utf-8").read().split("\n"):
    if line.startswith(("<<<<<<< ", ">>>>>>> ")) or line == "=======":
        # "<<<<<<<" and "=======" open/continue the block; ">>>>>>>" closes it.
        inside = not line.startswith(">>>>>>> ")
        continue
    if inside and line in seen:
        continue
    seen.add(line); out.append(line)
open(path, "w", encoding="utf-8").write("\n".join(out))
