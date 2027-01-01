"""Download-or-build recommendation from acquire.search results (stdlib only).

Rules from AGENTS.md "Download, don't build": CC0 preferred, CC-BY allowed with
credit, anything with an unclear license is rejected; the low tier budget is
under 250 draw calls and 600k triangles for a whole scene, so one prop above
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
import json
import math
import re
import subprocess
import sys
import tempfile
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))
import acquire

PROP_TRI_LIMIT = 20_000  # one prop; the whole low-tier scene gets 600k
# License prefixes accepted for a download (CC0, or CC-BY with credit).
OK_LICENSES = ("CC0", "CC-BY")


def license_ok(license_text: str) -> bool:
    """True for CC0 / CC-BY; empty or unknown text is rejected."""
    return license_text.strip().upper().startswith(OK_LICENSES)


# Query and asset words folded together before matching (stem -> canonical word).
SYNONYMS = {"couch": "sofa", "settee": "sofa", "cup": "mug", "trainer": "sneaker", "automobile": "car",
            "lorry": "truck", "tv": "television", "bin": "trash"}
# a modifier that turns the object into a different thing (pocket watch is not a watch you wear)
CLASS_CHANGERS = {"pocket", "toy", "miniature", "doll", "fob", "chain"}
# How many ranked hits the report lists.
TOP_N = 3
# Tags that mark a model as rigged or animated (--rigged).
RIG_TAGS = {"rigged", "animated", "skeleton", "armature"}


def is_rigged(asset: acquire.Asset) -> bool:
    """True when the source says the model is animated, or a tag says rigged/animated/skeleton/armature."""
    return bool(asset.animated) or bool(RIG_TAGS & {t.strip().lower() for t in asset.tags})


def _stem(w: str) -> str:
    """Crude English stem (plurals only) so "chairs" matches "chair"."""
    w = w.lower()
    if w.endswith("ies") and len(w) > 4:
        w = w[:-3] + "y"
    elif w.endswith("es") and w[:-2].endswith(("s", "x", "ch", "sh")):
        w = w[:-2]
    elif w.endswith("s") and not w.endswith("ss") and len(w) > 3:
        w = w[:-1]
    return SYNONYMS.get(w, w)


def _tokens(text: str) -> list[str]:
    """Stemmed lowercase words of text."""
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
    """One report line for a search hit; rel 2 is a match, otherwise weak. Untrusted text is repr()'d."""
    tris = f"{a.polycount} tris" if a.polycount else "tris unknown"
    extra = f", by {', '.join(a.authors)!r}" if a.authors else ""  # repr: untrusted text
    extra += f", {a.likes} likes" if a.likes is not None else ""
    extra += f", {a.views} views" if a.views is not None else ""
    return f"  {'match' if rel == 2 else 'weak'}: {a.id} {a.name!r} ({a.license}, {tris}{extra})"


# Words that mark a stylized look, dropped by --realistic.
STYLIZED = ("low poly", "lowpoly", "cartoon", "stylized", "stylised", "toon", "voxel", "chibi", "pixel")


def parse_tris_range(text: str) -> tuple[int, int]:
    """"5000-60000" -> (5000, 60000); anything else is a ValueError."""
    m = re.fullmatch(r"\s*(\d+)\s*-\s*(\d+)\s*", text)
    if not m or int(m[1]) > int(m[2]):
        raise ValueError(f"--tris-range {text!r}: need A-B with whole numbers and A <= B, e.g. 5000-60000")
    return int(m[1]), int(m[2])


def _rated(hits: list[acquire.Asset], query: str, kind: str, exclude: Sequence[str], rigged: bool,
           realistic: bool, tris_range: tuple[int, int] | None) -> list[tuple[int, acquire.Asset]]:
    """Usable hits as (relevance, asset), best first; relevance 0 is dropped. Hits over acquire.MAX_TRIS
    (fetch refuses them) rank below every fetchable one. Unknown triangle counts fail a --tris-range."""
    usable = [a for a in hits if a.kind == kind and license_ok(a.license) and not excluded(a, exclude) and (not rigged or is_rigged(a))
              and not (realistic and excluded(a, STYLIZED))
              and not (tris_range and (a.polycount is None or not tris_range[0] <= a.polycount <= tris_range[1]))]
    keyed = [((a.polycount or 0) <= acquire.MAX_TRIS, _rank_key(a, query), -i, a) for i, a in enumerate(usable)]
    keyed.sort(key=lambda r: r[:3], reverse=True)
    return [(k[0], a) for _, k, _, a in keyed if k[0] > 0]


def recommend(hits: list[acquire.Asset], query: str, kind: str = "models", exclude: Sequence[str] = (), rigged: bool = False,
              realistic: bool = False, tris_range: tuple[int, int] | None = None) -> str:
    """Pick the best relevant, usable hit of `kind`; weak or no relevance means build. ``rigged`` keeps rigged/animated hits only;
    ``realistic`` drops low poly/cartoon/voxel-style hits; ``tris_range`` keeps only hits inside (lo, hi)."""
    rated = _rated(hits, query, kind, exclude, rigged, realistic, tris_range)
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


TILE, TEXT_H, COLS = 256, 64, 4  # thumbnail box, caption strip, tiles per row


def _image_ext(data: bytes) -> str:
    """File extension for image bytes by magic number (PNG or JPEG), or "" if unknown."""
    return ".png" if data[:8] == b"\x89PNG\r\n\x1a\n" else ".jpg" if data[:3] == b"\xff\xd8\xff" else ""


# 5x7 bitmap font, 7 rows per glyph top to bottom, 5 bits per row (unlisted characters draw as "?").
_GLYPHS = (
    "A 0E 11 11 1F 11 11 11|B 1E 11 11 1E 11 11 1E|C 0E 11 10 10 10 11 0E|D 1E 11 11 11 11 11 1E|E 1F 10 10 1E 10 10 1F|"
    "F 1F 10 10 1E 10 10 10|G 0E 11 10 17 11 11 0F|H 11 11 11 1F 11 11 11|I 0E 04 04 04 04 04 0E|J 07 02 02 02 02 12 0C|"
    "K 11 12 14 18 14 12 11|L 10 10 10 10 10 10 1F|M 11 1B 15 15 11 11 11|N 11 11 19 15 13 11 11|O 0E 11 11 11 11 11 0E|"
    "P 1E 11 11 1E 10 10 10|Q 0E 11 11 11 15 12 0D|R 1E 11 11 1E 14 12 11|S 0F 10 10 0E 01 01 1E|T 1F 04 04 04 04 04 04|"
    "U 11 11 11 11 11 11 0E|V 11 11 11 11 11 0A 04|W 11 11 11 15 15 15 0A|X 11 11 0A 04 0A 11 11|Y 11 11 0A 04 04 04 04|"
    "Z 1F 01 02 04 08 10 1F|0 0E 11 13 15 19 11 0E|1 04 0C 04 04 04 04 0E|2 0E 11 01 02 04 08 1F|3 1F 02 04 02 01 11 0E|"
    "4 02 06 0A 12 1F 02 02|5 1F 10 1E 01 01 11 0E|6 06 08 10 1E 11 11 0E|7 1F 01 02 04 08 08 08|8 0E 11 11 0E 11 11 0E|"
    "9 0E 11 11 0F 01 02 0C|. 00 00 00 00 00 0C 0C|- 00 00 00 1F 00 00 00|_ 00 00 00 00 00 00 1F|: 00 0C 0C 00 0C 0C 00|"
    "/ 01 02 02 04 08 08 10|( 02 04 08 08 08 04 02|) 08 04 02 02 02 04 08|+ 00 04 04 1F 04 04 00|, 00 00 00 00 0C 04 08|"
    "' 0C 04 08 00 00 00 00|? 0E 11 01 02 04 00 04|  00 00 00 00 00 00 00"
)
FONT = {g[0]: tuple(int(h, 16) for h in g[2:].split()) for g in _GLYPHS.split("|")}
CAPTION_CHARS = 20  # 20 glyphs * 12 px fits the 256 px tile


def contact_sheet(rated: list[tuple[int, acquire.Asset]], out_dir: Path, n: int = 12,
                  get: Callable[..., bytes] = acquire._get) -> Path:
    """Download the top `n` thumbnails and montage them into out_dir/sheet.png (via Blender; PIL is not required).

    out_dir must not exist or be empty. Every thumbnail URL goes through acquire.check_url (https + host
    allowlist) before `get` is called, and `get` (acquire._get) checks it again and every redirect.
    A missing, refused or non-image thumbnail leaves a blank tile.
    """
    if out_dir.exists() and (not out_dir.is_dir() or any(out_dir.iterdir())):
        raise ValueError(f"--sheet {str(out_dir)!r} must be a new or empty directory")
    if n < 1:
        raise ValueError("--sheet-n must be at least 1")
    out_dir.mkdir(parents=True, exist_ok=True)
    tiles: list[dict[str, object]] = []
    with tempfile.TemporaryDirectory(prefix="decide-sheet-") as tmp:
        for i, (_, a) in enumerate(rated[:n]):
            path = ""
            try:
                acquire.check_url(a.preview)  # refuse before any request, even through a fake `get`
                data = get(a.preview, binary=True)
                if ext := _image_ext(data):
                    path = str(Path(tmp, f"t{i}{ext}"))
                    Path(path).write_bytes(data)
            except (ValueError, RuntimeError, TimeoutError) as e:
                print(f"thumbnail {a.id}: {acquire.redact(str(e))[:120]}", file=sys.stderr)
            tris = f"{a.polycount} tris" if a.polycount else "tris unknown"
            tiles.append({"img": path, "lines": [a.name, a.license, tris]})
        spec = Path(tmp, "spec.json")
        spec.write_text(json.dumps({"tiles": tiles, "out": str(out_dir / "sheet.png")}))
        r = subprocess.run(["blender", "--background", "--factory-startup", "--python-exit-code", "1",
                            "--python", str(Path(__file__).resolve()), "--", str(spec)],
                           capture_output=True, text=True, timeout=300)
    if r.returncode or not (out_dir / "sheet.png").exists():
        raise RuntimeError(f"sheet render failed: {(r.stdout + r.stderr)[-600:]}")
    return out_dir / "sheet.png"


def _render_sheet(spec_path: str) -> None:
    """Runs inside Blender: paste each thumbnail into a grid (numpy), then draw each caption."""
    import bpy  # noqa: PLC0415
    import numpy as np  # noqa: PLC0415

    spec = json.loads(Path(spec_path).read_text())
    tiles = spec["tiles"]
    rows = -(-len(tiles) // COLS)
    cols = min(COLS, len(tiles))
    w, h = cols * TILE, rows * (TILE + TEXT_H)
    sheet = bpy.data.images.new("sheet", w, h, alpha=True)
    buf = np.zeros((h, w, 4), np.float32)
    buf[..., 3] = 1.0
    buf[..., :3] = 0.12
    for i, t in enumerate(tiles):
        x0, y0 = (i % cols) * TILE, (rows - 1 - i // cols) * (TILE + TEXT_H)  # row 0 is the bottom
        if t["img"]:
            img = bpy.data.images.load(t["img"])
            iw, ih = img.size
            if iw and ih:
                sc = min(TILE / iw, TILE / ih)
                nw, nh = max(1, int(iw * sc)), max(1, int(ih * sc))
                px = np.empty(iw * ih * 4, np.float32)
                img.pixels.foreach_get(px)
                px = px.reshape(ih, iw, 4)
                ys, xs = (np.arange(nh) / sc).astype(int).clip(0, ih - 1), (np.arange(nw) / sc).astype(int).clip(0, iw - 1)
                small = px[ys][:, xs]
                ox, oy = (TILE - nw) // 2, TEXT_H + (TILE - nh) // 2
                buf[y0 + oy:y0 + oy + nh, x0 + ox:x0 + ox + nw] = small
            bpy.data.images.remove(img)
    for i, t in enumerate(tiles):  # captions: blf cannot draw in headless Blender, so use the 5x7 font below
        x0, y0 = (i % cols) * TILE, (rows - 1 - i // cols) * (TILE + TEXT_H)
        for j, line in enumerate(t["lines"]):
            _draw_text(buf, x0 + 6, y0 + TEXT_H - 18 - j * 18, line[:CAPTION_CHARS])
    sheet.pixels.foreach_set(buf.ravel())
    sheet.filepath_raw = spec["out"]
    sheet.file_format = "PNG"
    sheet.save()


def _draw_text(buf: Any, x: int, y: int, text: str, scale: int = 2) -> None:
    """White text into the RGBA buffer, bottom-left of the first glyph at (x, y); unknown characters draw as '?'."""
    import numpy as np  # noqa: PLC0415

    for c in text.upper():
        rows = FONT.get(c, FONT["?"])
        glyph = np.array([[(r >> (4 - k)) & 1 for k in range(5)] for r in reversed(rows)], bool)  # row 0 = bottom
        glyph = np.kron(glyph, np.ones((scale, scale), bool))
        h, w = glyph.shape
        buf[y:y + h, x:x + w, :3][glyph] = 1.0
        x += 6 * scale


def build_or_download(query: str, kind: str = "models", exclude: Sequence[str] = (), rigged: bool = False,
                      realistic: bool = False, tris_range: tuple[int, int] | None = None, sheet: Path | None = None,
                      sheet_n: int = 12) -> str:
    """Search the sources and return the build-or-download recommendation text, optionally with a thumbnail sheet."""
    notes: list[str] = []
    hits = acquire.search(query, kinds=(kind,), notes=notes)
    out = recommend(hits, query, kind, exclude, rigged, realistic, tris_range)
    if sheet:
        out += f"\ncontact sheet: {contact_sheet(_rated(hits, query, kind, exclude, rigged, realistic, tris_range), sheet, sheet_n)}"
    sources = "sources: polyhaven, ambientcg" + "".join(f"; {n}" for n in notes)
    return f"{sources}\n{out}"


def _main() -> None:
    """CLI entry point; flags filter the search (see --help)."""
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("query", nargs="*")
    ap.add_argument("--exclude", action="append", default=[], help="drop hits containing these words (repeatable)")
    ap.add_argument("--rigged", action="store_true", help="only rigged/animated models (Sketchfab animationCount or a rigged/animated tag)")
    ap.add_argument("--realistic", action="store_true", help="drop hits named or tagged low poly, cartoon, stylized, toon, voxel, chibi, pixel")
    ap.add_argument("--tris-range", help="keep only hits with A-B triangles (unknown counts are dropped)")
    ap.add_argument("--sheet", type=Path, help="new or empty dir: write sheet.png, a montage of the top candidates (needs blender)")
    ap.add_argument("--sheet-n", type=int, default=12, help="candidates on the sheet (default 12)")
    ns = ap.parse_args()
    try:
        [excluded(acquire.Asset("x", "x", "x", "models", []), [e]) for e in ns.exclude]  # validate before any network call
        rng = parse_tris_range(ns.tris_range) if ns.tris_range else None
        if ns.sheet and (ns.sheet.exists() and (not ns.sheet.is_dir() or any(ns.sheet.iterdir())) or ns.sheet_n < 1):
            raise ValueError(f"--sheet {str(ns.sheet)!r} must be a new or empty dir and --sheet-n at least 1")
    except ValueError as e:
        ap.error(str(e))
    print(build_or_download(" ".join(ns.query) or "barrel", exclude=ns.exclude, rigged=ns.rigged, realistic=ns.realistic,
                            tris_range=rng, sheet=ns.sheet, sheet_n=ns.sheet_n))


if __name__ == "__main__":
    try:
        import bpy  # noqa: F401, PLC0415
    except ImportError:
        _main()
    else:  # started by contact_sheet(): `blender --python decide.py -- spec.json`
        if "--" not in sys.argv[:-1]:  # bpy imports under plain Python too (the bpy wheel): no spec, so a usage error
            sys.exit("usage: blender --background --python decide.py -- <spec.json> (contact_sheet() starts this; "
                     "the CLI is `python3 art/lib/blender/decide.py <query>` without bpy installed)")
        _render_sheet(sys.argv[sys.argv.index("--") + 1])
