"""Download-or-build recommendation from acquire.search results (stdlib only).

Rules from AGENTS.md "Download, don't build": CC0 preferred, CC-BY allowed with
credit, anything with an unclear license is rejected; the low tier budget is
under 250 draw calls and 300k triangles for a whole scene, so one prop above
PROP_TRI_LIMIT is flagged as "download, then decimate".

    python3 -I art/lib/blender/decide.py "wooden barrel"
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import acquire

PROP_TRI_LIMIT = 20_000  # one prop; the whole low-tier scene gets 300k
OK_LICENSES = ("CC0", "CC-BY")


def license_ok(license_text: str) -> bool:
    """True for CC0 / CC-BY; empty or unknown text is rejected."""
    return license_text.strip().upper().startswith(OK_LICENSES)


SYNONYMS = {"couch": "sofa", "settee": "sofa", "cup": "mug", "trainer": "sneaker", "automobile": "car",
            "lorry": "truck", "tv": "television", "bin": "trash"}
# a modifier that turns the object into a different thing (pocket watch is not a watch you wear)
CLASS_CHANGERS = {"pocket", "toy", "miniature", "doll", "fob", "chain"}
TOP_N = 3


def _stem(w: str) -> str:
    w = w.lower()
    if w.endswith("ies") and len(w) > 4:
        w = w[:-3] + "y"
    elif w.endswith("es") and w[:-2].endswith(("s", "x", "ch", "sh")):
        w = w[:-2]
    elif w.endswith("s") and not w.endswith("ss") and len(w) > 3:
        w = w[:-1]
    return SYNONYMS.get(w, w)


def _tokens(text: str) -> list[str]:
    return [_stem(t) for t in re.split(r"[^A-Za-z]+", text) if t]


def _has(words: list[str], stem: str) -> bool:
    """Exact word, or a compound that ends in it (wristwatch ~ watch)."""
    return any(w == stem or (len(stem) > 3 and w.endswith(stem)) for w in words)


def relevance(asset: acquire.Asset, query: str) -> int:
    """2 = every query word is in the id/name/tags, 1 = weak (head noun only, or a class-changing
    modifier like 'pocket'), 0 = unrelated. The head noun is the query's last word."""
    q = _tokens(query)
    if not q:
        return 0
    words = _tokens(f"{asset.asset_id} {asset.name} {' '.join(asset.tags)}")
    if not _has(words, q[-1]):
        return 0
    if CLASS_CHANGERS & set(words) - set(q) or not all(_has(words, t) for t in q):
        return 1
    return 2


def _line(a: acquire.Asset, rel: int) -> str:
    tris = f"{a.polycount} tris" if a.polycount else "tris unknown"
    return f"  {'match' if rel == 2 else 'weak'}: {a.id} {a.name!r} ({a.license}, {tris})"


def recommend(hits: list[acquire.Asset], query: str, kind: str = "models") -> str:
    """Pick the best relevant, usable hit of `kind`; weak or no relevance means build."""
    usable = [a for a in hits if a.kind == kind and license_ok(a.license)]
    rated = sorted(((relevance(a, query), -i, a) for i, a in enumerate(usable)), key=lambda r: r[:2], reverse=True)
    rated = [(r, a) for r, _, a in rated if r > 0]
    if not rated:
        return f"build: nothing suitable for {query!r} (no relevant CC0/CC-BY {kind} hit)"
    top = "\n".join(_line(a, r) for r, a in rated[:TOP_N])
    rel, best = rated[0]
    if rel < 2:
        return (f"weak match, probably build {query!r}: verify shape and scale before downloading\n{top}")
    tris = f"{best.polycount} tris" if best.polycount else "tris unknown"
    note = ""
    if best.polycount and best.polycount > PROP_TRI_LIMIT:
        note = f"; over {PROP_TRI_LIMIT} tris, decimate before use"
    credit = "" if best.license.startswith("CC0") else "; needs credit"
    return (f"download {best.id} ({best.license}, {tris}, preview {best.preview}){credit}{note}\n"
            f"{top}\nread the name before trusting the hit")


def build_or_download(query: str, kind: str = "models") -> str:
    notes: list[str] = []
    out = recommend(acquire.search(query, kinds=(kind,), notes=notes), query, kind)
    sources = "sources: polyhaven, ambientcg" + "".join(f"; {n}" for n in notes)
    return f"{sources}\n{out}"


if __name__ == "__main__":
    print(build_or_download(" ".join(sys.argv[1:]) or "barrel"))
