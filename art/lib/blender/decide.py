"""Download-or-build recommendation from acquire.search results (stdlib only).

Rules from AGENTS.md "Download, don't build": CC0 preferred, CC-BY allowed with
credit, anything with an unclear license is rejected; the low tier budget is
under 250 draw calls and 300k triangles for a whole scene, so one prop above
PROP_TRI_LIMIT is flagged as "download, then decimate".

    python3 -I art/lib/blender/decide.py "five-door hatchback car" --exclude three-door --exclude coupe

Ranking: relevance (every query word in id/name/tags), then how many query
words are in the NAME (not only tags), then in tags, then popularity (likes and
views, Sketchfab only), then the API's own order. ``--exclude`` drops any hit
whose id, name or tags contain all the words of that phrase ("three-door").
``--rigged`` keeps only models Sketchfab marks as animated (animationCount > 0) or tags rigged/animated/skeleton;
the other sources say nothing about rigs, so their hits are dropped.
"""

from __future__ import annotations

import argparse
import math
import re
import sys
from collections.abc import Sequence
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
RIG_TAGS = {"rigged", "animated", "skeleton", "armature"}


def is_rigged(asset: acquire.Asset) -> bool:
    """True when the source says the model is animated, or a tag says rigged/animated/skeleton/armature."""
    return bool(asset.animated) or bool(RIG_TAGS & {t.strip().lower() for t in asset.tags})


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


def _exclude_tokens(text: str) -> list[str]:
    """Lowercase letter/digit runs, no stemming: "3-door" -> ["3", "door"], "4x4" -> ["4x4"]."""
    return re.findall(r"[a-z0-9]+", text.lower())


def excluded(asset: acquire.Asset, phrases: Sequence[str]) -> bool:
    """True when a phrase appears as adjacent whole words in the asset's id, name or one tag.

    "3-door" matches "Compact 3-door hatch" but not "5-door" or "outdoor chair". A phrase
    with no letters or digits is a ValueError (it would silently exclude nothing).
    """
    fields = [_exclude_tokens(f) for f in (asset.asset_id, asset.name, *asset.tags)]
    for p in phrases:
        t = _exclude_tokens(p)
        if not t:
            raise ValueError(f"--exclude {p!r} has no letters or digits")
        if any(f[i:i + len(t)] == t for f in fields for i in range(len(f) - len(t) + 1)):
            return True
    return False


def _rank_key(asset: acquire.Asset, query: str) -> tuple[int, int, int, float]:
    """Higher is better: relevance, query words in the name, query words in tags, popularity."""
    q = _tokens(query)
    name, tags = _tokens(f"{asset.asset_id} {asset.name}"), _tokens(" ".join(asset.tags))
    pop = math.log1p(asset.likes or 0) + 0.5 * math.log1p(asset.views or 0)
    return relevance(asset, query), sum(_has(name, t) for t in q), sum(_has(tags, t) for t in q), pop


def _line(a: acquire.Asset, rel: int) -> str:
    tris = f"{a.polycount} tris" if a.polycount else "tris unknown"
    extra = f", by {', '.join(a.authors)!r}" if a.authors else ""  # repr: untrusted text
    extra += f", {a.likes} likes" if a.likes is not None else ""
    extra += f", {a.views} views" if a.views is not None else ""
    return f"  {'match' if rel == 2 else 'weak'}: {a.id} {a.name!r} ({a.license}, {tris}{extra})"


def recommend(hits: list[acquire.Asset], query: str, kind: str = "models", exclude: Sequence[str] = (), rigged: bool = False) -> str:
    """Pick the best relevant, usable hit of `kind`; weak or no relevance means build. ``rigged`` keeps rigged/animated hits only."""
    usable = [a for a in hits if a.kind == kind and license_ok(a.license) and not excluded(a, exclude) and (not rigged or is_rigged(a))]
    rated = sorted(((_rank_key(a, query), -i, a) for i, a in enumerate(usable)), key=lambda r: (r[0], r[1]), reverse=True)
    rated = [(k[0], a) for k, _, a in rated if k[0] > 0]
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


def build_or_download(query: str, kind: str = "models", exclude: Sequence[str] = (), rigged: bool = False) -> str:
    notes: list[str] = []
    out = recommend(acquire.search(query, kinds=(kind,), notes=notes), query, kind, exclude, rigged)
    sources = "sources: polyhaven, ambientcg" + "".join(f"; {n}" for n in notes)
    return f"{sources}\n{out}"


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("query", nargs="*")
    ap.add_argument("--exclude", action="append", default=[], help="drop hits containing these words (repeatable)")
    ap.add_argument("--rigged", action="store_true", help="only rigged/animated models (Sketchfab animationCount or a rigged/animated tag)")
    ns = ap.parse_args()
    try:
        [excluded(acquire.Asset("x", "x", "x", "models", []), [e]) for e in ns.exclude]  # validate before any network call
    except ValueError as e:
        ap.error(str(e))
    print(build_or_download(" ".join(ns.query) or "barrel", exclude=ns.exclude, rigged=ns.rigged))
