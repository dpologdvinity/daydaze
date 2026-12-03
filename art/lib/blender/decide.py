"""Download-or-build recommendation from acquire.search results (stdlib only).

Rules from AGENTS.md "Download, don't build": CC0 preferred, CC-BY allowed with
credit, anything with an unclear license is rejected; the low tier budget is
under 250 draw calls and 300k triangles for a whole scene, so one prop above
PROP_TRI_LIMIT is flagged as "download, then decimate".

    python3 -I art/lib/blender/decide.py "wooden barrel"
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import acquire  # noqa: E402  (sibling module; path set just above)

PROP_TRI_LIMIT = 20_000  # one prop; the whole low-tier scene gets 300k
OK_LICENSES = ("CC0", "CC-BY")


def license_ok(license_text: str) -> bool:
    """True for CC0 / CC-BY; empty or unknown text is rejected."""
    return license_text.strip().upper().startswith(OK_LICENSES)


def recommend(hits: list[acquire.Asset], query: str, kind: str = "models") -> str:
    """Pick the best usable hit of `kind`, or say to build."""
    usable = [a for a in hits if a.kind == kind and license_ok(a.license)]
    if not usable:
        return f"build: nothing suitable for {query!r} (no CC0/CC-BY {kind} hit)"
    best = usable[0]
    tris = f"{best.polycount} tris" if best.polycount else "tris unknown"
    note = ""
    if best.polycount and best.polycount > PROP_TRI_LIMIT:
        note = f"; over {PROP_TRI_LIMIT} tris, decimate before use"
    credit = "" if best.license.startswith("CC0") else "; needs credit"
    return f"download {best.id} ({best.license}, {tris}, preview {best.preview}){credit}{note}"


def build_or_download(query: str, kind: str = "models") -> str:
    return recommend(acquire.search(query, kinds=(kind,)), query, kind)


if __name__ == "__main__":
    print(build_or_download(" ".join(sys.argv[1:]) or "barrel"))
