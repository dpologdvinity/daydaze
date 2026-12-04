"""Appearance report of the lamp render against a real photo (Wikimedia Commons, CC0).

    blender -b --factory-startup --python appear.py -- <photo.jpg> <render.png> <out.json>

The photo is File:Type 1228 desk lamp ... Anglepoise ... DSC01568.jpg by Daderot, CC0 1.0; it is never committed.
Masks come from ``appearance.report`` automatically (plain-backdrop heuristic); the museum wall is not a plain
backdrop, so treat the numbers as indicative, not exact.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "art/lib/blender"))
import appearance  # noqa: E402

photo, render, out = sys.argv[sys.argv.index("--") + 1:][:3]
rep = appearance.report(photo, render)
hints = appearance.verdict(rep)
Path(out).write_text(json.dumps({"report": rep, "verdict": hints}, indent=1, default=str))
print("APPEARANCE", json.dumps(hints))
