"""Find and download free 3D models, textures and HDRIs (stdlib only, keyless).

Sources: Poly Haven (https://api.polyhaven.com, CC0) for models, textures and
HDRIs; ambientCG (https://ambientcg.com/api/v2, CC0) for textures, HDRIs and a
few scanned 3D models. Both are polite-by-design: one request at a time with a
small delay, a User-Agent naming the project, and the Poly Haven index cached
under /tmp/acquire/cache for a day.

Downloaded files are untrusted data: `fetch` writes only inside `out_dir`
(rejecting absolute or `..` paths, including in zip members), caps sizes, and
logs an md5 for every file. Nothing downloaded is ever executed.

CLI (run isolated so a planted module cannot be imported):
    python3 -I art/lib/blender/acquire.py search "wooden barrel"
    python3 -I art/lib/blender/acquire.py fetch polyhaven:barrel_03 /tmp/acquire/barrel_03
    python3 -I art/lib/blender/acquire.py row polyhaven:barrel_03 "Props: oil drum"
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

UA = "daydaze-asset-acquire/0.1 (+https://github.com/dpologdvinity/daydaze)"
CACHE = Path("/tmp/acquire/cache")
CACHE_TTL_S = 24 * 3600
PH_API = "https://api.polyhaven.com"
ACG_API = "https://ambientcg.com/api/v2/full_json"
MAX_FILE_BYTES = 150 * 1024 * 1024
MAX_UNZIPPED_BYTES = 400 * 1024 * 1024
TIMEOUT_S = 60
REQUEST_GAP_S = 0.25
_PH_TYPES = {"hdris": 0, "textures": 1, "models": 2}
_PH_KIND = {v: k for k, v in _PH_TYPES.items()}

_last_request = 0.0


@dataclass
class Asset:
    """One search hit. `id` is `<source>:<asset id>` so `fetch` needs no hints."""

    source: str  # "polyhaven" | "ambientcg"
    asset_id: str
    name: str
    kind: str  # "models" | "textures" | "hdris"
    authors: list[str]
    license: str = "CC0 1.0"
    polycount: int | None = None
    preview: str = ""
    score: float = 0.0
    tags: list[str] = field(default_factory=list)

    @property
    def id(self) -> str:
        return f"{self.source}:{self.asset_id}"

    @property
    def url(self) -> str:
        if self.source == "polyhaven":
            return f"https://polyhaven.com/a/{self.asset_id}"
        return f"https://ambientcg.com/view?id={self.asset_id}"


# ---------------------------------------------------------------- guards


def safe_join(base: Path, rel: str) -> Path:
    """Join `rel` under `base`, raising ValueError if it would escape."""
    if not rel or rel.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", rel):
        raise ValueError(f"unsafe path: {rel!r}")
    target = (base / rel).resolve()
    if base.resolve() not in target.parents:
        raise ValueError(f"unsafe path: {rel!r}")
    return target


def check_size(size: int, limit: int = MAX_FILE_BYTES) -> None:
    if size > limit:
        raise ValueError(f"file too large: {size} bytes > {limit}")


# ---------------------------------------------------------------- http


def _get(url: str, binary: bool = False, headers: dict[str, str] | None = None) -> bytes:
    global _last_request
    wait = REQUEST_GAP_S - (time.monotonic() - _last_request)
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=TIMEOUT_S) as resp:
        data = resp.read(MAX_FILE_BYTES + 1)
    _last_request = time.monotonic()
    check_size(len(data))
    return data


def _json(url: str) -> object:
    return json.loads(_get(url))


def _cached_json(name: str, url: str) -> object:
    path = CACHE / name
    if path.exists() and time.time() - path.stat().st_mtime < CACHE_TTL_S:
        return json.loads(path.read_text())
    data = _json(url)
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))
    return data


# ---------------------------------------------------------------- search


def _tokens(text: str) -> list[str]:
    return [t for t in re.split(r"[^a-z0-9]+", text.lower()) if t]


def rank_polyhaven(query: str, index: dict[str, dict], kind: str) -> list[Asset]:
    """Score Poly Haven index entries: id/name hit 3, tag 2, category 1."""
    toks = _tokens(query)
    hits: list[Asset] = []
    for aid, e in index.items():
        name_toks = set(_tokens(aid + " " + str(e.get("name", ""))))
        tags = {t for tag in e.get("tags", []) for t in _tokens(tag)}
        cats = {t for c in e.get("categories", []) for t in _tokens(c)}
        score = sum(
            3 * (t in name_toks) + 2 * (t in tags) + 1 * (t in cats) for t in toks
        )
        if score == 0:
            continue
        hits.append(
            Asset(
                source="polyhaven",
                asset_id=aid,
                name=str(e.get("name", aid)),
                kind=kind,
                authors=sorted(e.get("authors", {})),
                polycount=e.get("polycount"),
                preview=f"https://cdn.polyhaven.com/asset_img/thumbs/{aid}.png?width=256",
                score=float(score),
                tags=list(e.get("tags", [])),
            )
        )
    # Higher score first; among ties prefer the lighter mesh (None sorts last).
    hits.sort(key=lambda a: (-a.score, a.polycount if a.polycount is not None else 1e12))
    return hits


def parse_ambientcg(payload: dict, kind: str) -> list[Asset]:
    out: list[Asset] = []
    n = len(payload.get("foundAssets", []))
    for i, a in enumerate(payload.get("foundAssets", [])):
        prev = a.get("previewImage", {})
        out.append(
            Asset(
                source="ambientcg",
                asset_id=a["assetId"],
                name=a.get("displayName") or a["assetId"],
                kind=kind,
                authors=["Lennart Demes"],  # ambientCG's convention in docs/assets.md
                preview=prev.get("256-PNG") or prev.get("128-PNG") or "",
                score=float(n - i),  # API already ranks by relevance/popularity
                tags=list(a.get("tags", [])),
            )
        )
    return out


def search(
    query: str, kinds: tuple[str, ...] = ("models", "textures", "hdris"), limit: int = 8
) -> list[Asset]:
    """Search Poly Haven and ambientCG; returns at most `limit` hits per kind."""
    results: list[Asset] = []
    for kind in kinds:
        ph = _cached_json(f"ph_{kind}.json", f"{PH_API}/assets?t={kind}")
        if isinstance(ph, dict):
            results += rank_polyhaven(query, ph, kind)[:limit]
        acg_type = {"models": "3d-model", "textures": "material", "hdris": "hdri"}[kind]
        q = urllib.parse.urlencode(
            {"q": query, "type": acg_type, "limit": limit, "include": "previewData,tagData"}
        )
        acg = _json(f"{ACG_API}?{q}")
        if isinstance(acg, dict):
            results += parse_ambientcg(acg, kind)
    return results


# ---------------------------------------------------------------- fetch


def _download(url: str, dest: Path, md5: str | None = None) -> str:
    data = _get(url)
    digest = hashlib.md5(data).hexdigest()
    if md5 and digest != md5:
        raise ValueError(f"md5 mismatch for {url}: {digest} != {md5}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    print(f"  {dest.name}  {len(data)} bytes  md5={digest}  sha256={hashlib.sha256(data).hexdigest()[:16]}")
    return digest


def _ph_files(aid: str, res: str, fmt: str, tree: dict) -> list[tuple[str, str, str | None]]:
    """(relative path, url, md5) entries for one resolution+format of a model."""
    try:
        entry = tree[fmt][res][fmt]
    except KeyError:
        raise ValueError(f"{aid}: no {fmt} at {res}") from None
    files = [(entry["url"].rsplit("/", 1)[-1], entry["url"], entry.get("md5"))]
    for rel, inc in entry.get("include", {}).items():
        files.append((rel, inc["url"], inc.get("md5")))
    return files


def plan_polyhaven(asset: Asset, tree: dict, res: str, fmt: str) -> list[tuple[str, str, str | None]]:
    """Which files to download for a Poly Haven asset (pure, unit-testable)."""
    if asset.kind == "models":
        return _ph_files(asset.asset_id, res, fmt, tree)
    if asset.kind == "hdris":
        e = tree["hdri"][res]["hdr"]
        return [(e["url"].rsplit("/", 1)[-1], e["url"], e.get("md5"))]
    plan = []
    for slot in ("Diffuse", "nor_gl", "Rough", "Metal", "Displacement", "arm"):
        e = tree.get(slot, {}).get(res, {})
        e = e.get("jpg") or e.get("png")
        if e:
            plan.append((e["url"].rsplit("/", 1)[-1], e["url"], e.get("md5")))
    return plan


def _acg_zip_url(asset_id: str, res: str) -> str:
    q = urllib.parse.urlencode({"id": asset_id, "include": "downloadData"})
    payload = _json(f"{ACG_API}?{q}")
    want = f"{res.upper()}-JPG"
    for a in payload.get("foundAssets", []):  # type: ignore[union-attr]
        for folder in a["downloadFolders"].values():
            for cat in folder["downloadFiletypeCategories"].values():
                for d in cat["downloads"]:
                    if d["attribute"] == want:
                        check_size(d["size"])
                        return d["downloadLink"]
    raise ValueError(f"{asset_id}: no {want} download")


def safe_extract(zip_path: Path, out_dir: Path) -> list[str]:
    """Extract a zip refusing traversal, absolute paths and oversized archives."""
    names: list[str] = []
    with zipfile.ZipFile(zip_path) as zf:
        check_size(sum(i.file_size for i in zf.infolist()), MAX_UNZIPPED_BYTES)
        for info in zf.infolist():
            if info.is_dir():
                continue
            dest = safe_join(out_dir, info.filename)
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(zf.read(info))
            names.append(info.filename)
    return names


def fetch(asset: Asset, out_dir: str | Path, resolution: str = "1k", fmt: str = "gltf") -> list[Path]:
    """Download `asset` into the NEW EMPTY directory `out_dir`; returns file paths."""
    out = Path(out_dir)
    if out.exists() and any(out.iterdir()):
        raise ValueError(f"{out} is not empty; use a new directory per asset")
    out.mkdir(parents=True, exist_ok=True)
    if fmt not in ("gltf", "blend", "fbx"):
        raise ValueError(f"unsupported fmt {fmt!r}")
    written: list[Path] = []
    if asset.source == "polyhaven":
        tree = _json(f"{PH_API}/files/{asset.asset_id}")
        assert isinstance(tree, dict)
        for rel, url, md5 in plan_polyhaven(asset, tree, resolution.lower(), fmt):
            dest = safe_join(out, rel)
            _download(url, dest, md5)
            written.append(dest)
    elif asset.source == "ambientcg":
        zpath = out / f"{asset.asset_id}_{resolution.upper()}.zip"
        _download(_acg_zip_url(asset.asset_id, resolution), zpath)
        written = [safe_join(out, n) for n in safe_extract(zpath, out)]
        written.append(zpath)
    else:
        raise ValueError(f"unknown source {asset.source}")
    return written


def get_asset(spec: str) -> Asset:
    """Resolve `polyhaven:<id>` / `ambientcg:<id>` to an Asset (one request)."""
    source, _, aid = spec.partition(":")
    if source == "polyhaven":
        e = _json(f"{PH_API}/info/{urllib.parse.quote(aid)}")
        assert isinstance(e, dict)
        return Asset(
            "polyhaven", aid, str(e.get("name", aid)), _PH_KIND[int(e["type"])],
            sorted(e.get("authors", {})), polycount=e.get("polycount"),
            tags=list(e.get("tags", [])),
        )
    if source == "ambientcg":
        q = urllib.parse.urlencode({"id": aid, "include": "previewData"})
        hits = parse_ambientcg(_json(f"{ACG_API}?{q}"), "textures")  # type: ignore[arg-type]
        if hits:
            return hits[0]
    raise ValueError(f"cannot resolve {spec!r}")


# ---------------------------------------------------------------- ledger


def license_row(asset: Asset, used_for: str) -> dict[str, str]:
    """Return the docs/assets.md row and the src/game/credits.ts entry text.

    credits.test.ts needs all five fields identical in both, no pipes, plain
    text, absolute URLs. CC0 still gets a row (the ledger is the audit trail).
    """
    if "|" in used_for:
        raise ValueError("used_for must not contain a pipe")
    names = ", ".join(asset.authors)
    if asset.source == "ambientcg":
        author = "ambientCG (Lennart Demes)"
    else:
        author = f"Poly Haven ({names})" if names else "Poly Haven"
    cells = [asset.name, author, asset.license, asset.url, used_for]
    ts = "\n".join(
        [
            "      {",
            f"        title: {json.dumps(cells[0])},",
            f"        author: {json.dumps(cells[1])},",
            f"        license: {json.dumps(cells[2])},",
            f"        url: {json.dumps(cells[3])},",
            f"        usedFor: {json.dumps(cells[4])},",
            "      },",
        ]
    )
    return {"markdown": "| " + " | ".join(cells) + " |", "credits_ts": ts}


def _main(argv: list[str]) -> int:
    if len(argv) >= 2 and argv[0] == "search":
        for a in search(" ".join(argv[1:])):
            tri = f"{a.polycount} tris" if a.polycount else "-"
            print(f"{a.id:34} {a.kind:8} {a.license:8} {tri:>10}  {a.name}  [{', '.join(a.authors)}]")
        return 0
    if len(argv) >= 3 and argv[0] == "fetch":
        res = argv[3] if len(argv) > 3 else "1k"
        fmt = argv[4] if len(argv) > 4 else "gltf"
        for p in fetch(get_asset(argv[1]), argv[2], res, fmt):
            print(p)
        return 0
    if len(argv) == 3 and argv[0] == "row":
        r = license_row(get_asset(argv[1]), argv[2])
        print(r["markdown"], r["credits_ts"], sep="\n\n")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(_main(sys.argv[1:]))
